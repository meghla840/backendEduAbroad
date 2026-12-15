/**
 * Edu Abroad - Google Sheets backend (Google Apps Script)
 * -------------------------------------------------------------------------
 * This script turns ONE Google Sheet into the database for the whole website.
 * The sheet is split into SECTORS (tabs). Each kind of data lives in its own tab:
 *
 *   PROTECTED (red)   Users          login + signup data (never shown to other users)
 *                     Clients        client personal information, documents, application stage
 *   CONTENT (green)   BlogPosts      news, events, success stories, podcasts
 *                     CompanyProfile company details + statistics
 *                     Team, Partners, Universities
 *   INBOX (blue)      Comments, Appointments, ContactMessages
 *   PRIVATE (grey)    Payments, DocChecks, ActivityLog
 *
 * The README tab (created by setup) lists every sector and who can read it.
 *
 * HOW TO USE (full guide: SETUP-GOOGLE-SHEETS.md)
 *   1. Create a Google Sheet, open Extensions > Apps Script, paste this file.
 *   2. Run setup() once (this also asks Google for permission).
 *   3. Deploy > New deployment > Web app (Execute as: Me, Access: Anyone).
 *   4. Paste the Web app URL into SHEETS_API_URL in js/app-data.js.
 *   5. Open admin-setup.html on your website and create the admin account yourself.
 *      That works ONLY ONCE: after the first admin exists, nobody can sign up as admin.
 *
 * SECURITY NOTES
 *   - Passwords are never stored: only a salted, repeatedly hashed value.
 *   - Logins return a signed token (valid TOKEN_DAYS days). Every private
 *     request is checked against that token AND the Users tab, so the
 *     browser can never grant itself admin rights.
 *   - Visitors can only: read public content, register, log in, send an
 *     appointment / contact message / comment, and count blog views.
 *   - Do NOT share the spreadsheet with people you do not trust; anyone who
 *     can open it can read user data.
 */

var CONFIG = {
  ADMIN_NAME: 'Edu Abroad Admin',
  ADMIN_EMAIL: 'admin@eduabroad.com.bd',
  ADMIN_PASSWORD: 'CHANGE-THIS-BEFORE-RUNNING-setup',   // OPTIONAL. Only needed if you do not want to use admin-setup.html (then delete it after setup)
  ADMIN_SETUP_CODE: '',          // OPTIONAL extra protection: if you type a secret code here, admin-setup.html asks for it

  SPREADSHEET_ID: '',            // leave empty when this script was opened from the sheet (Extensions > Apps Script)
  TOKEN_DAYS: 14,
  HASH_ROUNDS: 300,
  UPLOAD_FOLDER: 'EduAbroad Uploads',
  MAX_UPLOAD_BYTES: 8 * 1024 * 1024,
  FREE_TRIAL_DAYS: 7,
  DOC_CHECK_PRICE: 100,
  DOC_CHECK_BUNDLE: 4,
  LOG_KEEP: 500
};

var DOCUMENT_TYPE_IDS = ['passport', 'academic', 'english_test', 'bank_statement', 'sop', 'photo', 'cv'];
var PLAN_IDS = ['free', 'premium'];

/* Column types: s = text, n = number, b = TRUE/FALSE, j = JSON (list/object), x = extra fields as JSON */
var TABS = {
  /* ---------- PROTECTED ---------- */
  Users: [['id', 's'], ['role', 's'], ['name', 's'], ['email', 's'], ['phone', 's'], ['passwordHash', 's'], ['salt', 's'],
    ['createdAt', 's'], ['lastLoginAt', 's'], ['loginCount', 'n']],
  Clients: [['userId', 's'], ['name', 's'], ['email', 's'], ['phone', 's'], ['country', 's'], ['destination', 's'], ['plan', 's'],
    ['trialEndsAt', 's'], ['stageIndex', 'n'], ['docCheckFreeUsed', 'b'], ['docCheckCredits', 'n'], ['documents', 'j'], ['notifications', 'j']],
  /* ---------- CONTENT ---------- */
  BlogPosts: [['id', 's'], ['type', 's'], ['title', 's'], ['excerpt', 's'], ['content', 's'], ['coverImage', 's'], ['videoUrl', 's'],
    ['author', 's'], ['category', 's'], ['eventDate', 's'], ['location', 's'], ['ctaUrl', 's'], ['ctaLabel', 's'],
    ['published', 'b'], ['createdAt', 's'], ['views', 'n'], ['extra', 'x']],
  CompanyProfile: [['key', 's'], ['value', 's'], ['label', 's'], ['group', 's']],
  Team: [['id', 's'], ['name', 's'], ['designation', 's'], ['department', 's'], ['since', 'n'], ['isPartner', 'b'], ['bio', 's'],
    ['photo', 's'], ['linkedin', 's'], ['order', 'n'], ['extra', 'x']],
  Partners: [['id', 's'], ['name', 's'], ['country', 's'], ['logo', 's'], ['extra', 'x']],
  Universities: [['id', 's'], ['name', 's'], ['country', 's'], ['city', 's'], ['logo', 's'], ['image', 's'], ['minAge', 'n'], ['maxAge', 'n'],
    ['minIELTS', 'n'], ['minBudgetBDT', 'n'], ['tuitionLabel', 's'], ['qualification', 's'], ['subjects', 'j'], ['documents', 'j'],
    ['ranking', 's'], ['popular', 'b'], ['levels', 'j'], ['extra', 'x']],
  /* ---------- INBOX ---------- */
  Comments: [['id', 's'], ['createdAt', 's'], ['pageId', 's'], ['pageTitle', 's'], ['name', 's'], ['email', 's'], ['message', 's'],
    ['rating', 'n'], ['approved', 'b'], ['extra', 'x']],
  Appointments: [['id', 's'], ['createdAt', 's'], ['status', 's'], ['name', 's'], ['phone', 's'], ['email', 's'], ['date', 's'],
    ['time', 's'], ['topic', 's'], ['message', 's'], ['extra', 'x']],
  ContactMessages: [['id', 's'], ['createdAt', 's'], ['status', 's'], ['name', 's'], ['email', 's'], ['phone', 's'], ['subject', 's'],
    ['message', 's'], ['extra', 'x']],
  /* ---------- PRIVATE ---------- */
  Payments: [['id', 's'], ['createdAt', 's'], ['userId', 's'], ['userName', 's'], ['kind', 's'], ['amount', 'n'], ['status', 's'], ['note', 's']],
  DocChecks: [['userId', 's'], ['updatedAt', 's'], ['history', 'j']],
  ActivityLog: [['id', 's'], ['at', 's'], ['text', 's']]
};

/* Which fields of a user live in which tab. A user is always handled as ONE object in the code below;
   saveUser_() splits it into the Users row (login data) and the Clients row (personal information). */
var USER_COLS = ['id', 'role', 'name', 'email', 'phone', 'passwordHash', 'salt', 'createdAt', 'lastLoginAt', 'loginCount'];
var CLIENT_COLS = ['country', 'destination', 'plan', 'trialEndsAt', 'stageIndex', 'docCheckFreeUsed', 'docCheckCredits', 'documents', 'notifications'];

/* WHAT A CLIENT CAN FETCH about themself in the client portal (edit this list to change it).
   Everything else (other users, passwords, Drive links, payments, ...) is never sent to a client. */
var CLIENT_CAN_SEE = ['id', 'role', 'name', 'email', 'phone', 'country', 'destination', 'plan', 'createdAt', 'trialEndsAt',
  'stageIndex', 'docCheckFreeUsed', 'docCheckCredits', 'documents', 'notifications'];

/* Default company information (written to the CompanyProfile tab by setup(); edit it in the sheet afterwards). */
var COMPANY_DEFAULTS = [
  { key: 'companyName', value: 'Edu Abroad Limited', label: 'Company name', group: 'about' },
  { key: 'email', value: 'info@eduabroad.com.bd', label: 'Public email', group: 'contact' },
  { key: 'phone', value: '+8809643212223', label: 'Public phone', group: 'contact' },
  { key: 'address', value: 'Sahajadpur, Confidence Center, Tower 2, Flat 11 - ABC, Dhaka, Bangladesh', label: 'Office address', group: 'contact' },
  { key: 'foundedYear', value: '2016', label: 'Founded (year)', group: 'stats' },
  { key: 'studentsPlaced', value: '10,000+', label: 'Students placed', group: 'stats' },
  { key: 'visaSuccessRate', value: '98%', label: 'Visa success rate', group: 'stats' },
  { key: 'partnerUniversities', value: '450+', label: 'Partner universities', group: 'stats' },
  { key: 'countriesServed', value: '12+', label: 'Countries served', group: 'stats' }
];

/* The sectors, used for the README tab, tab colours and tab protection. */
var SECTORS = [
  { tab: 'Users', color: '#dc2626', protect: true, area: 'PROTECTED', stores: 'Login and signup data: user ID, name, email, phone, role, password hash, signup date, last login.', client: 'Only their own record (never the password).', admin: 'All users (never the password hash).' },
  { tab: 'Clients', color: '#dc2626', protect: true, area: 'PROTECTED', stores: 'Client personal information: country, destination, plan, application stage, documents, notifications.', client: 'Only their own record.', admin: 'All clients. Can verify documents, change stage and plan.' },
  { tab: 'BlogPosts', color: '#16a34a', area: 'CONTENT', stores: 'News, events, success stories and podcasts.', client: 'Published posts (public).', admin: 'Create, edit, delete, publish.' },
  { tab: 'CompanyProfile', color: '#16a34a', area: 'CONTENT', stores: 'Company details (name, contact, address) and statistics. Edit the "value" column.', client: 'Read (public).', admin: 'Edit.' },
  { tab: 'Team', color: '#16a34a', area: 'CONTENT', stores: 'Team members.', client: 'Read (public).', admin: 'Create, edit, delete.' },
  { tab: 'Partners', color: '#16a34a', area: 'CONTENT', stores: 'Partner universities and logos.', client: 'Read (public).', admin: 'Create, delete.' },
  { tab: 'Universities', color: '#16a34a', area: 'CONTENT', stores: 'Universities used by the eligibility checker.', client: 'Read (public).', admin: 'Create, edit, delete.' },
  { tab: 'Comments', color: '#2563eb', area: 'INBOX', stores: 'Page comments and ratings. Set "approved" to FALSE to hide one.', client: 'Read approved comments, post a comment.', admin: 'Read all, hide, delete.' },
  { tab: 'Appointments', color: '#2563eb', area: 'INBOX', stores: 'Appointment requests from the booking form.', client: 'Can send a request. Cannot read the list.', admin: 'Read all, update status.' },
  { tab: 'ContactMessages', color: '#2563eb', area: 'INBOX', stores: 'Messages from the contact form.', client: 'Can send. Cannot read the list.', admin: 'Read all.' },
  { tab: 'Payments', color: '#6b7280', area: 'PRIVATE', stores: 'bKash / Nagad payment claims and premium requests. Verify them against your statement.', client: 'No access.', admin: 'Read.' },
  { tab: 'DocChecks', color: '#6b7280', area: 'PRIVATE', stores: 'Document-check results per user.', client: 'Only their own history.', admin: 'Read all.' },
  { tab: 'ActivityLog', color: '#6b7280', area: 'PRIVATE', stores: 'Activity feed shown on the admin dashboard.', client: 'No access.', admin: 'Read.' }
];

/* collection name used by the website -> tab name */
var COLLECTIONS = {
  blogPosts: 'BlogPosts', team: 'Team', partners: 'Partners', universities: 'Universities',
  appointments: 'Appointments', contactMessages: 'ContactMessages', comments: 'Comments'
};
var ADMIN_COLLECTIONS = ['blogPosts', 'team', 'partners', 'universities', 'appointments', 'contactMessages', 'comments'];

/* =============================== ENTRY POINTS =============================== */

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || 'ping';
    if (action === 'public') return out_(publicData_());
    var open = true, usersTab = ss_().getSheetByName('Users');
    if (usersTab && usersTab.getLastRow() > 1) open = !adminExists_();
    return out_({ ok: true, service: 'edu-abroad-sheets', time: now_(), ready: !open, adminSetupOpen: open, needsSetupCode: !!CONFIG.ADMIN_SETUP_CODE });
  } catch (err) {
    return fail_(err);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(req.action || '');
    var handler = HANDLERS[action];
    if (!handler) return out_({ ok: false, error: 'Unknown action.' });
    lock.waitLock(25000);
    var user = null;
    if (!PUBLIC_ACTIONS[action]) {
      user = authUser_(req.token);
      if (!user) return out_({ ok: false, error: 'unauthorized' });
    }
    return out_(handler(req, user));
  } catch (err) {
    return fail_(err);
  } finally {
    try { lock.releaseLock(); } catch (x) { /* not locked */ }
  }
}

var PUBLIC_ACTIONS = { registerAdmin: 1, register: 1, login: 1, bookAppointment: 1, submitContactMessage: 1, submitComment: 1, viewPost: 1 };

var HANDLERS = {
  register: register_, registerAdmin: registerAdmin_, login: login_, me: me_,
  updateProfile: updateProfile_, uploadDocument: uploadDocument_,
  consumeDocCheck: consumeDocCheck_, payForDocCheck: payForDocCheck_, saveDocCheckHistory: saveDocCheckHistory_,
  bookAppointment: function (r) { return publicInsert_('Appointments', r.row, 'New appointment request from ', { status: 'new' }); },
  submitContactMessage: function (r) { return publicInsert_('ContactMessages', r.row, 'New contact message from ', { status: 'new' }); },
  submitComment: function (r) { return publicInsert_('Comments', r.row, 'New comment from ', { approved: true }); },
  viewPost: viewPost_,
  adminData: adminData_, reviewDocument: reviewDocument_, setStage: setStage_, upgradePlan: upgradePlan_, deleteUser: deleteUser_,
  upsert: adminUpsert_, remove: adminRemove_, setCompanyProfile: setCompanyProfile_, importSeed: importSeed_
};

/* ================================== SETUP =================================== */

/** Run this ONCE from the Apps Script editor. Safe to run again. */
function setup() {
  ensureSetup_();
  if (adminExists_()) {
    Logger.log('Tabs are ready. An admin account already exists. (Forgot the password? Put a new one in CONFIG.ADMIN_PASSWORD and run resetAdminPassword.)');
    return;
  }
  var pw = CONFIG.ADMIN_PASSWORD;
  if (pw && pw.indexOf('CHANGE-THIS') !== 0 && pw.length >= 8) createOrResetAdmin_();
  else Logger.log('Tabs are ready. There is no admin account yet: open admin-setup.html on your website and create it there (this works only once).');
}

/* Creates the README + all tabs + default company info. Safe to run any number of times. */
function ensureSetup_() {
  var ss = ss_();
  readmeSheet_();                                              // README tab first, so it is the first tab
  Object.keys(TABS).forEach(function (name) { sheet_(name); });
  styleSectors_();
  if (readAll_('CompanyProfile').length === 0) COMPANY_DEFAULTS.forEach(function (row) { appendRow_('CompanyProfile', row); });
  try {                                                         // remove the empty default "Sheet1"
    var s1 = ss.getSheetByName('Sheet1');
    if (s1 && s1.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  } catch (e) { /* not important */ }
  secret_();
}

function adminExists_() { return readAll_('Users').some(function (u) { return u.role === 'admin'; }); }

/** Creates the admin account, or resets its password if the account already exists.
    Uses ADMIN_EMAIL and ADMIN_PASSWORD from CONFIG. Safe to run any time. */
function resetAdminPassword() { createOrResetAdmin_(); }

function createOrResetAdmin_() {
  if (!CONFIG.ADMIN_PASSWORD || CONFIG.ADMIN_PASSWORD.indexOf('CHANGE-THIS') === 0 || CONFIG.ADMIN_PASSWORD.length < 8) {
    throw new Error('Set ADMIN_EMAIL and a strong ADMIN_PASSWORD (8+ characters) in CONFIG, then run this again.');
  }
  Object.keys(TABS).forEach(function (name) { sheet_(name); });
  secret_();
  var email = CONFIG.ADMIN_EMAIL.toLowerCase(), salt = Utilities.getUuid();
  var u = userBy_('email', email);
  if (u) {
    u.salt = salt; u.passwordHash = hashPw_(CONFIG.ADMIN_PASSWORD, salt); u.role = 'admin';
    saveUser_(u);
    Logger.log('Password reset for ' + email + '. You can now log in with this email and the password in CONFIG. Then delete ADMIN_PASSWORD from this file.');
  } else {
    saveUser_({
      id: uid_('usr'), role: 'admin', name: CONFIG.ADMIN_NAME, email: email, phone: '',
      passwordHash: hashPw_(CONFIG.ADMIN_PASSWORD, salt), salt: salt, createdAt: now_(), lastLoginAt: '', loginCount: 0
    });
    Logger.log('Admin created: ' + email + '. You can now log in with this email and the password in CONFIG. Then delete ADMIN_PASSWORD from this file.');
  }
}

/** Run this from the editor when admin login fails, then read the "Execution log".
    It tells you exactly what is wrong. It does not change anything. */
function checkAdmin() {
  var email = CONFIG.ADMIN_EMAIL.toLowerCase(), ss = ss_();
  Logger.log('Spreadsheet being used: "' + ss.getName() + '"  ' + ss.getUrl());
  Logger.log('Admin email in CONFIG: ' + email);
  if (!ss.getSheetByName('Users')) { Logger.log('PROBLEM: there is no "Users" tab. Run setup().'); return; }
  var u = findBy_('Users', 'email', email);
  if (!u) {
    var emails = readAll_('Users').map(function (x) { return x.email + ' (' + x.role + ')'; });
    Logger.log('PROBLEM: no user with email ' + email + ' in the Users tab. Users found: ' + (emails.length ? emails.join(', ') : 'none') + '.');
    Logger.log('FIX: put your password in CONFIG.ADMIN_PASSWORD (8+ characters) and run resetAdminPassword.');
    return;
  }
  var match = safeEqual_(u.passwordHash, hashPw_(String(CONFIG.ADMIN_PASSWORD), u.salt));
  if (match) {
    Logger.log('OK: this admin exists (role: ' + u.role + ') and CONFIG.ADMIN_PASSWORD is its password.');
    Logger.log('If the website still says "Incorrect email or password", the website is NOT using this sheet. Check SHEETS_API_URL in js/app-data.js, and that this script is deployed (Deploy > Manage deployments).');
  } else {
    Logger.log('PROBLEM: the admin exists but CONFIG.ADMIN_PASSWORD is not its saved password.');
    Logger.log('FIX: set CONFIG.ADMIN_PASSWORD to the password you want and run resetAdminPassword.');
  }
}

/* README tab: a map of every sector and who may read it. */
function readmeSheet_() {
  var ss = ss_(), sh = ss.getSheetByName('README');
  if (!sh) sh = ss.insertSheet('README');
  var rows = [['Area', 'Tab (sector)', 'What it stores', 'Client / visitor can', 'Admin dashboard can']];
  SECTORS.forEach(function (x) { rows.push([x.area, x.tab, x.stores, x.client, x.admin]); });
  rows.push(['', '', '', '', '']);
  rows.push(['NOTE', '', 'This sheet is the database of the website. Do not share it with anyone you do not fully trust. Edit rows carefully: do not change the first row (column names) or the "id" values.', '', '']);
  sh.getRange(1, 1, rows.length, 5).setNumberFormat('@').setValues(rows);
  sh.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#e8f0fe');
  sh.setFrozenRows(1);
  sh.setTabColor('#111827');
  return sh;
}

/* Tab colours by area; the personal-data tabs get a warning when somebody edits them by hand. */
function styleSectors_() {
  SECTORS.forEach(function (x) {
    var sh = sheet_(x.tab);
    sh.setTabColor(x.color);
    if (x.protect) {
      try {
        if (sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length === 0) {
          sh.protect().setDescription('Protected personal data. Edit only if you know what you are doing.').setWarningOnly(true);
        }
      } catch (e) { /* protection is optional */ }
    }
  });
}

/* ============================== AUTH & USERS =============================== */

function register_(r) {
  var name = clean_(r.name, 120), email = clean_(r.email, 200).toLowerCase(), pw = String(r.password || '');
  if (!name || !email || !pw) return { ok: false, error: 'Please fill in all required fields.' };
  if (email.indexOf('@') < 1) return { ok: false, error: 'Please enter a valid email address.' };
  if (pw.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
  if (tooMany_('reg:' + email, 5, 3600)) return { ok: false, error: 'Too many attempts. Please try again later.' };
  if (findBy_('Users', 'email', email)) return { ok: false, error: 'An account with this email already exists. Please log in instead.' };
  var salt = Utilities.getUuid();
  var notes = [{ id: uid_('ntf'), text: 'Welcome to Edu Abroad! Please upload your documents to begin verification.', createdAt: now_(), read: false }];
  var user = {
    id: uid_('usr'), role: 'client', name: name, email: email, phone: clean_(r.phone, 40),
    passwordHash: hashPw_(pw, salt), salt: salt, plan: 'free',
    country: clean_(r.country, 80) || 'Bangladesh', destination: clean_(r.destination, 120) || 'Not decided yet',
    createdAt: now_(), lastLoginAt: now_(), loginCount: 1,
    trialEndsAt: new Date(Date.now() + CONFIG.FREE_TRIAL_DAYS * 864e5).toISOString(), stageIndex: 0,
    docCheckFreeUsed: false, docCheckCredits: 0, documents: blankDocs_(), notifications: notes
  };
  saveUser_(user);
  log_('New signup: ' + name + ' (' + email + ') on free plan.');
  if (r.plan === 'premium') {
    appendRow_('Payments', { id: uid_('pay'), createdAt: now_(), userId: user.id, userName: name, kind: 'premium-request', amount: 4999, status: 'requested', note: 'Chose Premium at signup. Activate the plan after payment is verified.' });
  }
  return { ok: true, user: clientView_(user), token: signToken_(user) };
}

/* One-time admin sign-up (admin-setup.html). It works ONLY while the sheet has no admin at all.
   As soon as the first admin exists this always answers "closed", for everybody, forever. */
function registerAdmin_(r) {
  if (adminExists_()) return { ok: false, closed: true, error: 'An admin account already exists, so admin sign-up is closed.' };
  if (tooMany_('adminsetup', 15, 3600)) return { ok: false, error: 'Too many attempts. Please try again later.' };
  if (CONFIG.ADMIN_SETUP_CODE && !safeEqual_(String(r.setupCode || ''), CONFIG.ADMIN_SETUP_CODE)) return { ok: false, error: 'The setup code is not correct.' };
  var name = clean_(r.name, 120), email = clean_(r.email, 200).toLowerCase(), pw = String(r.password || '');
  if (!name || !email) return { ok: false, error: 'Please fill in your name and email.' };
  if (email.indexOf('@') < 1) return { ok: false, error: 'Please enter a valid email address.' };
  if (pw.length < 8) return { ok: false, error: 'Use a password of at least 8 characters.' };
  if (findBy_('Users', 'email', email)) return { ok: false, error: 'This email is already registered as a normal account. Use a different email for the admin.' };
  ensureSetup_();
  var salt = Utilities.getUuid();
  var user = {
    id: uid_('usr'), role: 'admin', name: name, email: email, phone: clean_(r.phone, 40),
    passwordHash: hashPw_(pw, salt), salt: salt, createdAt: now_(), lastLoginAt: now_(), loginCount: 1
  };
  saveUser_(user);
  log_('Admin account created: ' + name + ' (' + email + '). Admin sign-up is now closed.');
  return { ok: true, user: clientView_(attachClient_(user, null)), token: signToken_(user) };
}

function login_(r) {
  var email = clean_(r.email, 200).toLowerCase();
  if (tooMany_('fail:' + email, 8, 600, true)) return { ok: false, error: 'Too many failed attempts. Please wait 10 minutes and try again.' };
  var u = userBy_('email', email);
  /* the password is checked against THIS email's own stored hash. The hash is computed even when the
     email does not exist, so the answer (and the time it takes) is the same for "no such email" and "wrong password". */
  var given = hashPw_(String(r.password || ''), u ? u.salt : 'no-such-user');
  if (!u || !safeEqual_(u.passwordHash, given)) {
    tooMany_('fail:' + email, 8, 600);          // count this failure
    return { ok: false, error: 'Incorrect email or password.' };
  }
  CacheService.getScriptCache().remove('cnt:fail:' + email);
  u.lastLoginAt = now_(); u.loginCount = (u.loginCount || 0) + 1;
  upsertRow_('Users', pick_(u, USER_COLS));
  log_(u.name + ' logged in.');
  return { ok: true, user: clientView_(u), token: signToken_(u) };
}

function me_(r, user) {
  var d = findBy_('DocChecks', 'userId', user.id);
  return { ok: true, user: clientView_(user), history: d ? d.history : null };
}

var SELF_EDITABLE = ['name', 'phone', 'country', 'destination', 'notifications'];

function updateProfile_(r, user) {
  var target = user;
  if (r.userId && r.userId !== user.id) {
    if (user.role !== 'admin') return { ok: false, error: 'forbidden' };
    target = userBy_('id', r.userId);
    if (!target) return { ok: false, error: 'User not found.' };
  }
  var patch = r.patch || {};
  SELF_EDITABLE.forEach(function (k) {
    if (patch[k] === undefined) return;
    if (k === 'notifications') { if (Array.isArray(patch[k])) target.notifications = patch[k].slice(0, 100); }
    else target[k] = clean_(patch[k], 200);
  });
  saveUser_(target);
  return { ok: true, user: clientView_(target) };
}

function uploadDocument_(r, user) {
  var typeId = String(r.typeId || '');
  if (DOCUMENT_TYPE_IDS.indexOf(typeId) < 0) return { ok: false, error: 'Unknown document type.' };
  var doc = user.documents.filter(function (d) { return d.typeId === typeId; })[0];
  if (!doc) { doc = { typeId: typeId, status: 'not_uploaded', fileName: null, uploadedAt: null, note: '', sizeLabel: null }; user.documents.push(doc); }
  var fileName = clean_(r.fileName, 200) || 'document';
  doc.status = 'pending'; doc.fileName = fileName; doc.sizeLabel = clean_(r.sizeLabel, 40) || null; doc.uploadedAt = now_(); doc.note = '';
  if (r.fileData) {
    var bytes = Utilities.base64Decode(String(r.fileData));
    if (bytes.length > CONFIG.MAX_UPLOAD_BYTES) return { ok: false, error: 'File is too large (max ' + Math.round(CONFIG.MAX_UPLOAD_BYTES / 1048576) + ' MB).' };
    var mime = /^(application\/pdf|image\/(jpeg|png))$/.test(String(r.mime)) ? String(r.mime) : 'application/octet-stream';
    var blob = Utilities.newBlob(bytes, mime, user.id + '_' + typeId + '_' + fileName.replace(/[^\w.\-]+/g, '_'));
    var file = uploadFolder_().createFile(blob);
    if (doc.fileId) { try { DriveApp.getFileById(doc.fileId).setTrashed(true); } catch (x) { /* old file already gone */ } }
    doc.fileId = file.getId(); doc.fileUrl = file.getUrl();
  }
  saveUser_(user);
  log_(user.name + ' uploaded ' + typeId + ' (' + fileName + ').');
  return { ok: true, user: clientView_(user) };
}

function consumeDocCheck_(r, user) {
  if (seenOp_(r.opId)) return { ok: true, dup: true };
  if (user.role === 'admin' || user.plan === 'premium') return { ok: true, unlimited: true };
  if (!user.docCheckFreeUsed) {
    user.docCheckFreeUsed = true; saveUser_(user);
    log_(user.name + ' used their free document check.');
    return { ok: true, usedFree: true };
  }
  if (user.docCheckCredits > 0) {
    user.docCheckCredits -= 1; saveUser_(user);
    log_(user.name + ' used a paid document check credit.');
    return { ok: true, usedCredit: true, remainingCredits: user.docCheckCredits };
  }
  return { ok: false, needPayment: true, price: CONFIG.DOC_CHECK_PRICE };
}

/* The website lets people pay by bKash/Nagad "Send Money" and confirm themselves.
   The server records every claim in the Payments tab so you can verify it against your bKash/Nagad statement. */
function payForDocCheck_(r, user) {
  if (seenOp_(r.opId)) return { ok: true, dup: true };
  user.docCheckCredits = (user.docCheckCredits || 0) + CONFIG.DOC_CHECK_BUNDLE;
  saveUser_(user);
  appendRow_('Payments', { id: uid_('pay'), createdAt: now_(), userId: user.id, userName: user.name, kind: 'doc-check-bundle', amount: CONFIG.DOC_CHECK_PRICE, status: 'claimed', note: 'Customer confirmed a bKash/Nagad payment. Verify it, or set the user credits back if it is not received.' });
  log_(user.name + ' paid ৳' + CONFIG.DOC_CHECK_PRICE + ' to unlock ' + CONFIG.DOC_CHECK_BUNDLE + ' more document checks.');
  return { ok: true, credits: user.docCheckCredits, added: CONFIG.DOC_CHECK_BUNDLE };
}

function saveDocCheckHistory_(r, user) {
  var userId = user.id;
  if (r.userId && r.userId !== user.id && user.role !== 'admin') return { ok: false, error: 'forbidden' };
  if (r.userId && user.role === 'admin') userId = r.userId;
  var list = Array.isArray(r.list) ? r.list : [];
  while (list.length > 1 && JSON.stringify(list).length > 45000) list.pop();     // a cell holds at most 50,000 characters
  upsertRow_('DocChecks', { userId: userId, updatedAt: now_(), history: list }, 'userId');
  return { ok: true };
}

/* ============================ PUBLIC FORM INPUTS ============================ */

function publicInsert_(tab, row, logPrefix, forced) {
  row = row || {};
  var key = 'form:' + tab + ':' + clean_(row.email || row.phone || row.name, 120).toLowerCase();
  if (seenOp_(row.id)) return { ok: true, dup: true };
  if (tooMany_(key, 8, 3600)) return { ok: false, error: 'Too many submissions. Please try again later.' };
  var out = {};
  Object.keys(row).forEach(function (k) { out[k] = typeof row[k] === 'string' ? row[k].slice(0, 4000) : row[k]; });
  out.id = clean_(row.id, 60) || uid_(tab.slice(0, 3).toLowerCase());
  out.createdAt = now_();
  Object.keys(forced).forEach(function (k) { out[k] = forced[k]; });
  appendRow_(tab, out);
  log_(logPrefix + (clean_(row.name, 80) || 'guest') + '.');
  if (tab === 'Comments') cacheClear_();
  return { ok: true };
}

function viewPost_(r) {
  var p = findBy_('BlogPosts', 'id', String(r.id || ''));
  if (p) { p.views = (p.views || 0) + 1; upsertRow_('BlogPosts', p); }
  return { ok: true };
}

/* ================================== ADMIN =================================== */

function requireAdmin_(user) { if (!user || user.role !== 'admin') throw new Error('forbidden'); }

function adminData_(r, user) {
  requireAdmin_(user);
  var users = allUsers_().map(adminUserView_);
  var checks = {};
  readAll_('DocChecks').forEach(function (d) { checks[d.userId] = d.history; });
  return {
    ok: true, users: users,
    appointments: readAll_('Appointments'), contactMessages: readAll_('ContactMessages'),
    comments: readAll_('Comments'), blogPosts: readAll_('BlogPosts'),
    activityLog: readAll_('ActivityLog').slice(-200).reverse(),
    payments: readAll_('Payments').slice(-200).reverse(), docChecks: checks
  };
}

function reviewDocument_(r, user) {
  requireAdmin_(user);
  var u = userBy_('id', r.userId); if (!u) return { ok: false, error: 'User not found.' };
  var doc = u.documents.filter(function (d) { return d.typeId === r.typeId; })[0]; if (!doc) return { ok: false, error: 'Document not found.' };
  var decision = r.decision === 'verified' ? 'verified' : 'rejected';
  doc.status = decision; doc.note = clean_(r.note, 300);
  u.notifications.unshift({ id: uid_('ntf'), createdAt: now_(), read: false,
    text: decision === 'verified' ? 'Your document "' + r.typeId + '" has been verified.' : 'Your document "' + r.typeId + '" was rejected: ' + (doc.note || 'Please re-upload.') });
  saveUser_(u);
  log_('Admin marked ' + r.typeId + ' for ' + u.name + ' as ' + decision + '.');
  return { ok: true };
}

function setStage_(r, user) {
  requireAdmin_(user);
  var u = userBy_('id', r.userId); if (!u) return { ok: false, error: 'User not found.' };
  u.stageIndex = Math.max(0, Math.min(4, Number(r.stageIndex) || 0));
  saveUser_(u);
  log_('Admin moved ' + u.name + ' to stage ' + (u.stageIndex + 1) + '.');
  return { ok: true };
}

function upgradePlan_(r, user) {
  requireAdmin_(user);
  if (PLAN_IDS.indexOf(r.planId) < 0) return { ok: false, error: 'Unknown plan.' };
  var u = userBy_('id', r.userId); if (!u) return { ok: false, error: 'User not found.' };
  u.plan = r.planId;
  u.trialEndsAt = r.planId === 'free' ? new Date(Date.now() + CONFIG.FREE_TRIAL_DAYS * 864e5).toISOString() : '';
  u.notifications.unshift({ id: uid_('ntf'), text: 'Your plan was updated to ' + (r.planId === 'free' ? 'Free Trial' : 'Premium') + '.', createdAt: now_(), read: false });
  saveUser_(u);
  log_(u.name + ' changed plan to ' + r.planId + '.');
  return { ok: true };
}

function deleteUser_(r, user) {
  requireAdmin_(user);
  var u = userBy_('id', r.userId); if (!u) return { ok: false, error: 'User not found.' };
  if (u.role === 'admin') return { ok: false, error: 'Admin accounts cannot be deleted here.' };
  removeUser_(u.id);
  log_('Admin deleted user: ' + u.name + ' (' + u.email + ').');
  return { ok: true };
}

function adminUpsert_(r, user) {
  requireAdmin_(user);
  var tab = COLLECTIONS[r.coll];
  if (!tab || ADMIN_COLLECTIONS.indexOf(r.coll) < 0 || !r.row || !r.row.id) return { ok: false, error: 'Bad request.' };
  var existing = findBy_(tab, 'id', String(r.row.id));
  upsertRow_(tab, existing ? Object.assign(existing, r.row) : r.row);
  cacheClear_();
  return { ok: true };
}

function adminRemove_(r, user) {
  requireAdmin_(user);
  var tab = COLLECTIONS[r.coll];
  if (!tab || !r.id) return { ok: false, error: 'Bad request.' };
  deleteRow_(tab, 'id', String(r.id));
  cacheClear_();
  return { ok: true };
}

function setCompanyProfile_(r, user) {
  requireAdmin_(user);
  var vals = r.values || {};
  Object.keys(vals).forEach(function (k) {
    k = clean_(k, 60);
    if (!k) return;
    var ex = findBy_('CompanyProfile', 'key', k);
    upsertRow_('CompanyProfile', { key: k, value: clean_(vals[k], 500), label: ex ? ex.label : k, group: ex ? ex.group : 'stats' }, 'key');
  });
  cacheClear_();
  return { ok: true };
}

/* CompanyProfile rows as one object: { companyName: "...", studentsPlaced: "10,000+", foundedYear: 2016, ... } */
function companyProfile_() {
  var o = {};
  readAll_('CompanyProfile').forEach(function (r) { o[r.key] = (r.group === 'stats' && /^\d{1,4}$/.test(r.value)) ? Number(r.value) : r.value; });
  return o;
}

/* Inserts demo content that is not in the sheet yet (never overwrites existing rows). */
function importSeed_(r, user) {
  requireAdmin_(user);
  var added = {};
  Object.keys(COLLECTIONS).forEach(function (coll) {
    var rows = r[coll];
    if (!Array.isArray(rows) || ADMIN_COLLECTIONS.indexOf(coll) < 0) return;
    var tab = COLLECTIONS[coll], have = {};
    readAll_(tab).forEach(function (x) { have[x.id] = 1; });
    var n = 0;
    rows.forEach(function (row) { if (row && row.id && !have[row.id]) { appendRow_(tab, row); n++; } });
    added[coll] = n;
  });
  if (r.companyProfile) {
    var haveKeys = {};
    readAll_('CompanyProfile').forEach(function (x) { haveKeys[x.key] = 1; });
    Object.keys(r.companyProfile).forEach(function (k) {
      if (haveKeys[k]) return;
      var def = COMPANY_DEFAULTS.filter(function (d) { return d.key === k; })[0] || { label: k, group: 'stats' };
      appendRow_('CompanyProfile', { key: k, value: clean_(r.companyProfile[k], 500), label: def.label, group: def.group });
    });
  }
  cacheClear_();
  log_('Admin imported demo content into the sheet.');
  return { ok: true, added: added };
}

/* ============================== PUBLIC READ ================================= */

function publicData_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('public');
  if (hit) return JSON.parse(hit);
  var posts = readAll_('BlogPosts');
  var data = {
    ok: true, time: now_(),
    blogPosts: posts.filter(function (p) { return p.published; }),
    team: readAll_('Team'), partners: readAll_('Partners'), universities: readAll_('Universities'),
    comments: readAll_('Comments').filter(function (c) { return c.approved !== false; }),
    companyProfile: companyProfile_(),
    counts: { blogPosts: posts.length, team: 0, partners: 0, universities: 0 }
  };
  data.counts.team = data.team.length; data.counts.partners = data.partners.length; data.counts.universities = data.universities.length;
  var json = JSON.stringify(data);
  if (json.length < 90000) cache.put('public', json, 60);        // CacheService values are limited to ~100 KB
  return data;
}

function cacheClear_() { try { CacheService.getScriptCache().remove('public'); } catch (e) { /* ignore */ } }

/* ============================ TOKENS & PASSWORDS ============================ */

function secret_() {
  var props = PropertiesService.getScriptProperties(), s = props.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SECRET', s); }
  return s;
}

function signToken_(user) {
  var body = Utilities.base64EncodeWebSafe(JSON.stringify({ uid: user.id, exp: Date.now() + CONFIG.TOKEN_DAYS * 864e5 }));
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, secret_()));
  return body + '.' + sig;
}

function authUser_(token) {
  token = String(token || '');
  var parts = token.split('.');
  if (parts.length !== 2) return null;
  var expected = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], secret_()));
  if (expected !== parts[1]) return null;
  var payload;
  try { payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString()); } catch (e) { return null; }
  if (!payload || !payload.exp || payload.exp < Date.now()) return null;
  return userBy_('id', payload.uid);
}

function hashPw_(password, salt) {
  var h = salt + ':' + password;
  for (var i = 0; i < CONFIG.HASH_ROUNDS; i++) {
    h = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt + password));
  }
  return h;
}

function safeEqual_(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

/* ---- users: one object in code, two tabs in the sheet (Users = login data, Clients = personal information) ---- */

function pick_(obj, keys) { var o = {}; keys.forEach(function (k) { o[k] = obj[k]; }); return o; }

function clientDefaults_(role) {
  return role === 'admin'
    ? { country: 'N/A', destination: 'N/A', plan: 'premium', trialEndsAt: '', stageIndex: 0, docCheckFreeUsed: false, docCheckCredits: 0, documents: [], notifications: [] }
    : { country: '', destination: '', plan: 'free', trialEndsAt: '', stageIndex: 0, docCheckFreeUsed: false, docCheckCredits: 0, documents: blankDocs_(), notifications: [] };
}

function attachClient_(u, c) {
  var merged = Object.assign({}, u, clientDefaults_(u.role));
  if (c) CLIENT_COLS.forEach(function (k) { if (c[k] !== null && c[k] !== undefined) merged[k] = c[k]; });
  merged.loginCount = merged.loginCount || 0;
  return merged;
}

function userBy_(col, value) {
  var u = findBy_('Users', col, value);
  return u ? attachClient_(u, findBy_('Clients', 'userId', u.id)) : null;
}

function allUsers_() {
  var byId = {};
  readAll_('Clients').forEach(function (c) { byId[c.userId] = c; });
  return readAll_('Users').map(function (u) { return attachClient_(u, byId[u.id]); });
}

function saveUser_(u) {
  upsertRow_('Users', pick_(u, USER_COLS));
  if (u.role !== 'admin') {
    var row = pick_(u, CLIENT_COLS);
    row.userId = u.id; row.name = u.name; row.email = u.email; row.phone = u.phone;   // name/email/phone are copies, for easy reading in the sheet
    upsertRow_('Clients', row, 'userId');
  }
}

function removeUser_(id) {
  deleteRow_('Users', 'id', id);
  deleteRow_('Clients', 'userId', id);
  deleteRow_('DocChecks', 'userId', id);
}

/* what a CLIENT receives about themself */
function clientView_(u) {
  var c = pick_(u, CLIENT_CAN_SEE);
  c.documents = (u.documents || []).map(function (d) {
    var x = {}; Object.keys(d).forEach(function (k) { if (k !== 'fileId' && k !== 'fileUrl') x[k] = d[k]; }); return x;
  });
  return c;
}

/* what the ADMIN dashboard receives about a user (everything except password data) */
function adminUserView_(u) {
  var c = {};
  Object.keys(u).forEach(function (k) { if (k !== 'passwordHash' && k !== 'salt') c[k] = u[k]; });
  return c;
}

/* ================================ SHEET LAYER =============================== */

function ss_() { return CONFIG.SPREADSHEET_ID ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }

function sheet_(name) {
  var ss = ss_(), sh = ss.getSheetByName(name);
  if (sh) return sh;
  var cols = TABS[name].map(function (c) { return c[0]; });
  sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, cols.length).setNumberFormat('@').setValues([cols]).setFontWeight('bold').setBackground('#e8f0fe');
  sh.setFrozenRows(1);
  return sh;
}

function readAll_(name) {
  var sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return [];
  var cols = TABS[name], values = sh.getRange(2, 1, last - 1, cols.length).getValues();
  return values.filter(function (row) { return String(row[0]) !== ''; }).map(function (row) { return fromRow_(cols, row); });
}

function fromRow_(cols, row) {
  var o = {};
  cols.forEach(function (c, i) {
    var v = row[i], name = c[0], type = c[1];
    if (type === 'x') { var ex = parseJson_(v, {}); Object.keys(ex).forEach(function (k) { if (o[k] === undefined) o[k] = ex[k]; }); }
    else if (type === 'n') o[name] = (v === '' || v === null) ? null : Number(v);
    else if (type === 'b') o[name] = (v === true || String(v).toLowerCase() === 'true');
    else if (type === 'j') o[name] = parseJson_(v, []);
    else o[name] = (v === null || v === undefined) ? '' : String(v);
  });
  return o;
}

function toRow_(cols, obj) {
  var known = {}, extra = {};
  var row = cols.map(function (c) {
    var name = c[0], type = c[1], v = obj[name];
    known[name] = 1;
    if (type === 'x') return '';
    if (type === 'n') return (v === null || v === undefined || v === '') ? '' : String(Number(v));
    if (type === 'b') return v ? 'TRUE' : 'FALSE';
    if (type === 'j') return JSON.stringify(v === undefined || v === null ? [] : v);
    return (v === null || v === undefined) ? '' : String(v);
  });
  Object.keys(obj).forEach(function (k) { if (!known[k]) extra[k] = obj[k]; });
  if (Object.keys(extra).length) cols.forEach(function (c, i) { if (c[1] === 'x') row[i] = JSON.stringify(extra); });
  return row;
}

function parseJson_(v, fallback) {
  if (v === '' || v === null || v === undefined) return fallback;
  try { return JSON.parse(v); } catch (e) { return fallback; }
}

function appendRow_(name, obj) {
  var sh = sheet_(name), cols = TABS[name], rowNo = Math.max(2, sh.getLastRow() + 1);
  if (rowNo > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
  sh.getRange(rowNo, 1, 1, cols.length).setNumberFormat('@').setValues([toRow_(cols, obj)]);
}

function findRowNo_(name, keyCol, value) {
  var sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return 0;
  var keyIdx = TABS[name].map(function (c) { return c[0]; }).indexOf(keyCol);
  var vals = sh.getRange(2, keyIdx + 1, last - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) { if (String(vals[i][0]) === String(value)) return i + 2; }
  return 0;
}

function findBy_(name, keyCol, value) {
  var rowNo = findRowNo_(name, keyCol, value);
  if (!rowNo) return null;
  var cols = TABS[name];
  return fromRow_(cols, sheet_(name).getRange(rowNo, 1, 1, cols.length).getValues()[0]);
}

function upsertRow_(name, obj, keyCol) {
  keyCol = keyCol || 'id';
  var rowNo = findRowNo_(name, keyCol, obj[keyCol]);
  if (!rowNo) return appendRow_(name, obj);
  var cols = TABS[name];
  sheet_(name).getRange(rowNo, 1, 1, cols.length).setNumberFormat('@').setValues([toRow_(cols, obj)]);
}

function deleteRow_(name, keyCol, value) {
  var rowNo = findRowNo_(name, keyCol, value);
  if (rowNo) sheet_(name).deleteRow(rowNo);
}

/* ================================== HELPERS ================================= */

function log_(text) {
  appendRow_('ActivityLog', { id: uid_('log'), at: now_(), text: text });
  var sh = sheet_('ActivityLog'), last = sh.getLastRow();
  if (last > CONFIG.LOG_KEEP + 100) sh.deleteRows(2, last - CONFIG.LOG_KEEP - 1);
}

function blankDocs_() {
  return DOCUMENT_TYPE_IDS.map(function (id) { return { typeId: id, status: 'not_uploaded', fileName: null, uploadedAt: null, note: '', sizeLabel: null }; });
}

function uploadFolder_() {
  var it = DriveApp.getFoldersByName(CONFIG.UPLOAD_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CONFIG.UPLOAD_FOLDER);
}

/* counts hits per key; with peek=true only checks. Returns true when the limit is reached. */
function tooMany_(key, limit, seconds, peek) {
  var cache = CacheService.getScriptCache(), k = 'cnt:' + key, n = Number(cache.get(k) || 0);
  if (peek) return n >= limit;
  cache.put(k, String(n + 1), seconds);
  return n + 1 > limit;
}

/* de-duplicates retries of the same request */
function seenOp_(opId) {
  if (!opId) return false;
  var cache = CacheService.getScriptCache(), k = 'op:' + String(opId).slice(0, 80);
  if (cache.get(k)) return true;
  cache.put(k, '1', 21600);
  return false;
}

function clean_(v, max) { return String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max || 500); }
function now_() { return new Date().toISOString(); }
function uid_(p) { return p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8); }
function out_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function fail_(err) {
  var msg = String(err && err.message || err);
  if (msg === 'forbidden') return out_({ ok: false, error: 'forbidden' });
  console.error(msg);
  return out_({ ok: false, error: 'Server error. Please try again.' });
}
