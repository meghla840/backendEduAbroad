# Edu Abroad: Google Sheet ke database hishebe set up kora (10 minute)

Ei guide follow korle tomar puro website (login, blog, appointment, documents, admin) ekta Google Sheet e save hobe.
Eta laptop/desktop browser e korle shobcheye sohoj.

## Ki ki file
| File | Kothay boshbe |
|---|---|
| `google-sheets/Code.gs` | Google Sheet er Apps Script e paste korbe |
| `js/app-data.js` | Website er `js/` folder e (URL boshiye) |
| `admin-setup.html` | Website e. Admin account banano r jonno (ekbar) |
| `check-setup.html` | Website e. Problem hole kon jaygay atke ache dekhay |

## Step by step

**1. Sheet banao**
sheets.google.com -> Blank spreadsheet -> naam dao `EduAbroad Database`.

**2. Code paste koro**
Sheet er menu: Extensions -> Apps Script. Je code ache shob muche `Code.gs` er puro code paste koro. Save koro (Ctrl+S).
(Ekhane email ba password likhte hobe na.)

**3. `setup` chalao (shudhu ekbar)**
Upore function dropdown theke `setup` select -> Run. Google permission chaibe: Review permissions -> tomar account -> Advanced -> "Go to project (unsafe)" -> Allow. (Eta tomar nijer script, tai warning normal.)
Sheet e README shoho 14 ta sector tab toiri hobe. Execution log e "There is no admin account yet" lekha dekhbe, eta thik ache, admin pore banabe.

**4. Web app deploy koro**
Deploy -> New deployment -> gear icon -> **Web app**
- Execute as: **Me**
- Who has access: **Anyone**

Deploy dao -> **Web app URL** copy koro (`https://script.google.com/macros/s/.../exec`).

**5. Website e URL boshao**
`js/app-data.js` e ei line khuje paw:
```js
var SHEETS_API_URL = "";
```
Quote er majhe URL paste koro. Sob file website e upload koro (`admin-setup.html` shoho).

**6. Admin account banao (nijei signup, ekbar)**
Browser e `tomar-site.com/admin-setup.html` kholo -> nam, email, password (8+ akkhor) dao -> **Create admin account**. Sathe sathe admin dashboard khule jabe.
- Eta **shudhu ekbar** kaj kore. Prothom admin toiri hole server permanently admin signup bondho kore dey, keu ar admin hishebe signup korte parbe na. Page ta tokhon "closed" dekhay.
- Eta deploy er pore-i, website share korar **age** koro, jate tomar age keu na kore.
- Kaj shesh hole `admin-setup.html` ar `check-setup.html` delete kore dao.
- Choto jinish: aro surokkha chaile `Code.gs` er `ADMIN_SETUP_CODE` e ekta gopon code likho. Tokhon admin-setup page oi code-o chaibe.

**7. Demo content import koro (ekbar)**
Admin email + password diye login koro -> Admin Dashboard. Bam-niche "Google Sheet connected" badge e **Import demo content to Sheet** button e click koro. Blog post, team, university shob Sheet e chole jabe. (CompanyProfile setup er shomoy-i bhora hoy.)

Jodi "Google Sheet problem" dekhay, Deploy er "Who has access" ta **Anyone** ache kina abar check koro.

## Sheet er sector (tab) gulo
Setup chalale Sheet e prothom tab `README` ashe: ekhane prottek sector er ki ache ar kar ki dekhar ordhikar, shob lekha thake. Tab er rong dekhei bujha jay:

| Rong | Tab | Ki save hoy | Client/visitor ki dekhte pare | Admin dashboard |
|---|---|---|---|---|
| Lal (protected) | **Users** | Login + signup data: user ID, name, email, phone, role, password hash, signup date, last login, login count | Shudhu nijer record (password kokhono na) | Shob user (password hash chhara) |
| Lal (protected) | **Clients** | Client er personal info: country, destination, plan, application stage, documents, notification | Shudhu nijer ta | Shob client, document verify, stage/plan change |
| Shobuj | **BlogPosts** | News, event, success story, podcast | Published post | Create/edit/delete |
| Shobuj | **CompanyProfile** | Company name, email, phone, address, stats (students placed etc.) | Public | Edit |
| Shobuj | Team, Partners, Universities | Team, partner, university list | Public | Edit |
| Nil | **Comments** | Page comment ar rating (`approved`=FALSE korle hide) | Approved comment dekhte + comment likhte | Shob, hide, delete |
| Nil | **Appointments** | Appointment request | Shudhu pathate pare, list dekhte pare na | Shob, status update |
| Nil | ContactMessages | Contact form message | Shudhu pathate pare | Shob |
| Dhushor (private) | Payments, DocChecks, ActivityLog | bKash/Nagad claim, document check result, admin activity | Kono access nai (DocChecks e shudhu nijer ta) | Shob |

Users ar Clients tab e hater edit korte gele Google warning dey (protected). Duto tab `userId` / `id` diye juro: ek jon user = Users tab e 1 row + Clients tab e 1 row. `Clients` tab er name/email/phone Users tab er copy, shudhu poRar subidhar jonno.

**Client portal ar admin dashboard e kon data fetch hobe** ta Code.gs er upore `CLIENT_CAN_SEE` list e ache (client nijer kon kon field dekhbe). Pore tumi bolle ami ei list ar admin dashboard er data bodle debo.

Client er upload kora document gulo Google Drive e `EduAbroad Uploads` folder e jay. Admin dashboard e "View file" link e click korle khule (tomar Google account diye login thakte hobe).

## Admin login hocche na? (2 ta test)
Apps Script e Code.gs bodlale **website bodlay na**. Website ta ashole Google Sheet e connected kina age dekho.

**Test 1: website kon mode e?**
Login page e demo admin diye try koro: `admin@eduabroad.com` / `Admin@123`.
- **Login hole** => website ekhono **demo mode e**. Fix: `js/app-data.js` e `SHEETS_API_URL` e Web app URL (`.../exec`) boshao, file upload koro, ar hard refresh koro.
- **Login na hole** => Sheet mode e ache, Test 2 koro.

**Test 2: `check-setup.html` kholo**
Ota bole dey: URL thik kina, backend uttor dichhe kina, ar **admin account ache kina**.
- "There is no admin account yet" dekhale `admin-setup.html` e giye admin banao (step 6).
- "An admin account exists" dekhale shei admin email + password diye login koro. Password bhule gele niche dekho.

**Password bhule gele (admin age theke ache)**
`Code.gs` e `ADMIN_EMAIL` ar `ADMIN_PASSWORD` (8+ akkhor) likho -> function list theke `resetAdminPassword` -> Run. Tarpor `ADMIN_PASSWORD` code theke muche dao. `checkAdmin` function Run korle Execution log e dekhay ki bhul ache.

## Code.gs bodlale
Deploy -> **Manage deployments** -> pencil -> Version: **New version** -> Deploy. Na korle purono code chole.

## Admin password bhule gele
`CONFIG.ADMIN_PASSWORD` e notun password lekho -> function dropdown theke `resetAdminPassword` -> Run -> password abar muche dao.

## Nirapotta (shokto kore mene chalo)
- **Sheet ta onno kauke share koro na.** Je Sheet khulte pare shob user er data dekhte pare.
- Password server e salted hash hishebe thake, browser e na. Login ar admin ar permission server e check hoy.
- Login token browser e 14 din thake. Public computer e logout kore nio.
- Payment ekhono "Send Money kore nijer confirm" system. Customer confirm korle credit chole jay ar `Payments` tab e entry hoy. Tai oi tab regularly verify koro. Real gateway (bKash/SSLCommerz) lagle alada kaj.
- Premium plan: signup e Premium choose korle account Free hoy ar `Payments` tab e "requested" entry hoy. Payment verify kore admin dashboard theke plan Premium kore dao.
- Google Apps Script er daily limit ache. Choto-medium site er jonno thik, kintu hajar hajar visitor ek sathe hole slow hote pare.

## Demo mode e fire jete
`SHEETS_API_URL = ""` kore dao. Website abar ager moto browser er moddhe cholbe (kono server lagbe na).
