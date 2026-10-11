/*!
 * Edu Abroad Limited - Front-end Application Engine
 * ---------------------------------------------------
 * Two modes:
 *   1. DEMO MODE  (SHEETS_API_URL below is empty): everything is saved in this
 *      browser's localStorage, so the site works with no server at all.
 *   2. GOOGLE SHEETS MODE (SHEETS_API_URL is set): a Google Sheet is the
 *      database. Public content (blog, team, partners, universities, comments)
 *      is loaded from the sheet; logins, documents, appointments, messages and
 *      all admin changes are saved to it through the Apps Script web app in
 *      google-sheets/Code.gs. localStorage is only a fast cache.
 *
 * Every page talks to window.EduAuth only, so the UI code is the same in both
 * modes. See SETUP-GOOGLE-SHEETS.md for the 10-minute setup.
 */
(function (window) {
  "use strict";

  /* >>> PASTE YOUR GOOGLE APPS SCRIPT "WEB APP URL" BETWEEN THE QUOTES (it ends with /exec).
         Leave it empty ("") to keep running in demo mode. <<< */
  var SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbxH-o33sJusWyMXhDm0NyHmULh8gfm-IqfBF8Jl5FEVkE6NIbOX9c-QlmTmcLYqP-zAbw/exec";
  if (window.EDU_SHEETS_URL) SHEETS_API_URL = String(window.EDU_SHEETS_URL);
  SHEETS_API_URL = SHEETS_API_URL.trim();
  var CLOUD = !!SHEETS_API_URL;

  var DB_KEY = CLOUD ? "eduabroad_cloud_v1" : "eduabroad_db_v1";
  var SESSION_KEY = CLOUD ? "eduabroad_cloud_session_v1" : "eduabroad_session_v1";

  var DOCUMENT_TYPES = [
    { id: "passport", label: "Passport (Bio Page)", required: true },
    { id: "academic", label: "Academic Transcripts / Certificates", required: true },
    { id: "english_test", label: "IELTS / Duolingo / English Test", required: true },
    { id: "bank_statement", label: "Bank Solvency / Statement", required: true },
    { id: "sop", label: "Statement of Purpose (SOP)", required: false },
    { id: "photo", label: "Passport-size Photograph", required: false },
    { id: "cv", label: "CV / Resume", required: false }
  ];

  var APPLICATION_STAGES = [
    "Profile Submitted",
    "Document Verification",
    "University / Visa Filing",
    "Interview Stage",
    "Approved & Ready to Fly"
  ];

  var PLANS = {
    free: { id: "free", name: "Free Trial", days: 7, price: 0, tagline: "Explore the platform for 7 days" },
    premium: { id: "premium", name: "Premium", days: null, price: 4999, tagline: "Full consultancy access, currency BDT/month" }
  };

  var COMPANY_STATS_SEED = {
    foundedYear: 2016,
    studentsPlaced: "10,000+",
    visaSuccessRate: "98%",
    partnerUniversities: "450+",
    countriesServed: "12+"
  };

  var TEAM_SEED = [
    { id: "emp_1", name: "Md. Rafiqul Islam", designation: "Founder & Chief Executive Officer", department: "Leadership", since: 2016, isPartner: true, bio: "Rafiqul founded Edu Abroad in 2016 with a mission to make world-class education accessible to every Bangladeshi student.", photo: "images/Edu-Abroad-Logo.png", linkedin: "#", order: 1 },
    { id: "emp_2", name: "Nusrat Jahan", designation: "Managing Director & Co-Founder", department: "Leadership", since: 2016, isPartner: true, bio: "Nusrat leads strategy and university partnerships, having built relationships with 450+ institutions across 12 countries.", photo: "images/Edu-Abroad-Logo.png", linkedin: "#", order: 2 },
    { id: "emp_3", name: "Tanvir Ahmed", designation: "Head of Visa & Immigration", department: "Visa Services", since: 2018, isPartner: false, bio: "Tanvir oversees all visa filing operations with a 98% success rate across USA, UK, Canada, Australia and Europe.", photo: "images/Edu-Abroad-Logo.png", linkedin: "#", order: 3 },
    { id: "emp_4", name: "Sadia Rahman", designation: "Senior Education Counselor", department: "Counseling", since: 2019, isPartner: false, bio: "Sadia has guided over 1,200 students into top-ranked universities across the UK and Australia.", photo: "images/Edu-Abroad-Logo.png", linkedin: "#", order: 4 },
    { id: "emp_5", name: "Imran Kabir", designation: "Business Development Manager", department: "Partnerships", since: 2020, isPartner: false, bio: "Imran manages university and institutional partnerships, expanding our destination network year over year.", photo: "images/Edu-Abroad-Logo.png", linkedin: "#", order: 5 },
    { id: "emp_6", name: "Farzana Akter", designation: "Documentation & Compliance Officer", department: "Operations", since: 2021, isPartner: false, bio: "Farzana ensures every application meets the exact documentation standards required by embassies and universities.", photo: "images/Edu-Abroad-Logo.png", linkedin: "#", order: 6 }
  ];

  var PARTNERS_SEED = [
    { id: "ptn_1", name: "University of Toronto", country: "Canada", logo: "images/Edu-Abroad-Logo.png" },
    { id: "ptn_2", name: "University of Melbourne", country: "Australia", logo: "images/Edu-Abroad-Logo.png" },
    { id: "ptn_3", name: "University of Manchester", country: "UK", logo: "images/Edu-Abroad-Logo.png" },
    { id: "ptn_4", name: "Arizona State University", country: "USA", logo: "images/Edu-Abroad-Logo.png" },
    { id: "ptn_5", name: "University of Auckland", country: "New Zealand", logo: "images/Edu-Abroad-Logo.png" },
    { id: "ptn_6", name: "Humber College", country: "Canada", logo: "images/Edu-Abroad-Logo.png" }
  ];

  var UNIVERSITIES_SEED = [
    { id: "uni_1", name: "University of Toronto", country: "Canada", city: "Toronto", logo: "images/logo_Black.png", image: "images/canada_destination_1772687624868.png", minAge: 17, maxAge: 35, minIELTS: 6.5, minBudgetBDT: 1800000, tuitionLabel: "৳18,00,000 - ৳28,00,000 / year", qualification: "HSC/A-Level with minimum GPA 4.0 (or equivalent) for Undergraduate/Honors; a 4-year Bachelor's degree with minimum CGPA 3.0 for Masters programs; a Master's degree with a strong research proposal for PhD.", subjects: ["Computer Science", "Business Administration", "Engineering", "Data Science", "Architecture"], documents: ["passport", "academic", "english_test", "bank_statement", "sop", "photo", "cv"], ranking: "QS #21", popular: true, levels: ["Honors", "Masters", "PhD"] },
    { id: "uni_2", name: "University of British Columbia", country: "Canada", city: "Vancouver", logo: "images/logo_Black.png", image: "images/canada/canada_sec_1.jpg", minAge: 17, maxAge: 35, minIELTS: 6.5, minBudgetBDT: 1600000, tuitionLabel: "৳16,00,000 - ৳25,00,000 / year", qualification: "HSC/A-Level with minimum GPA 3.5 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.8 for Masters programs.", subjects: ["Environmental Science", "Business", "Nursing", "Computer Engineering", "Media Studies"], documents: ["passport", "academic", "english_test", "bank_statement", "sop", "photo"], ranking: "QS #34", popular: true, levels: ["Honors", "Masters"] },
    { id: "uni_3", name: "University of Manchester", country: "UK", city: "Manchester", logo: "images/logo_Black.png", image: "images/uk_destination_1772687702581.png", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 1400000, tuitionLabel: "৳14,00,000 - ৳22,00,000 / year", qualification: "HSC/A-Level with minimum GPA 4.0 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.75 for Masters programs; Master's degree with research proposal for PhD.", subjects: ["Mechanical Engineering", "Economics", "Law", "Pharmacy", "Business Analytics"], documents: ["passport", "academic", "english_test", "bank_statement", "sop", "cv"], ranking: "QS #32", popular: true, levels: ["Honors", "Masters", "PhD"] },
    { id: "uni_4", name: "University of Leeds", country: "UK", city: "Leeds", logo: "images/logo_Black.png", image: "images/uk/uk_sec_5.jpg", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 1200000, tuitionLabel: "৳12,00,000 - ৳19,00,000 / year", qualification: "HSC/A-Level with minimum GPA 3.5 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.5 for Masters programs.", subjects: ["International Relations", "Civil Engineering", "Marketing", "Psychology", "Data Analytics"], documents: ["passport", "academic", "english_test", "bank_statement", "sop"], ranking: "QS #75", popular: false, levels: ["Honors", "Masters"] },
    { id: "uni_5", name: "Arizona State University", country: "USA", city: "Tempe, AZ", logo: "images/logo_Black.png", image: "images/usa_destination_1772687609887.png", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 1500000, tuitionLabel: "৳15,00,000 - ৳24,00,000 / year", qualification: "HSC/A-Level with minimum GPA 3.0 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.5 for Masters (MS/MBA) programs; Master's degree for PhD applicants.", subjects: ["Computer Science", "Supply Chain Management", "Journalism", "Biomedical Engineering", "Finance"], documents: ["passport", "academic", "english_test", "bank_statement", "sop", "cv"], ranking: "US #121", popular: true, levels: ["Honors", "Masters", "PhD"] },
    { id: "uni_6", name: "University of Texas at Dallas", country: "USA", city: "Dallas, TX", logo: "images/logo_Black.png", image: "images/usa/usa_sec_2.jpg", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 1300000, tuitionLabel: "৳13,00,000 - ৳21,00,000 / year", qualification: "HSC/A-Level with minimum GPA 3.0 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.75 for Masters programs.", subjects: ["Electrical Engineering", "Business Analytics", "Software Engineering", "Accounting", "Public Policy"], documents: ["passport", "academic", "english_test", "bank_statement", "sop"], ranking: "US #145", popular: false, levels: ["Honors", "Masters"] },
    { id: "uni_7", name: "University of Melbourne", country: "Australia", city: "Melbourne", logo: "images/logo_Black.png", image: "images/aus_destination_1772687687147.png", minAge: 17, maxAge: 40, minIELTS: 6.5, minBudgetBDT: 2000000, tuitionLabel: "৳20,00,000 - ৳30,00,000 / year", qualification: "HSC/A-Level with minimum GPA 4.0 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 3.0 for Masters programs; Master's degree with research proposal for PhD.", subjects: ["Medicine", "Commerce", "Data Science", "Architecture", "Law"], documents: ["passport", "academic", "english_test", "bank_statement", "sop", "photo", "cv"], ranking: "QS #14", popular: true, levels: ["Honors", "Masters", "PhD"] },
    { id: "uni_8", name: "Deakin University", country: "Australia", city: "Melbourne", logo: "images/logo_Black.png", image: "images/australia/australia_sec_1.jpg", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 1300000, tuitionLabel: "৳13,00,000 - ৳20,00,000 / year", qualification: "HSC/A-Level with minimum GPA 2.5 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.3 for Masters programs.", subjects: ["IT & Cybersecurity", "Criminology", "Nursing", "Sports Management", "Engineering"], documents: ["passport", "academic", "english_test", "bank_statement", "sop"], ranking: "QS #232", popular: false, levels: ["Honors", "Masters"] },
    { id: "uni_9", name: "University of Auckland", country: "New Zealand", city: "Auckland", logo: "images/logo_Black.png", image: "images/nz_destination_1772687718254.png", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 1400000, tuitionLabel: "৳14,00,000 - ৳22,00,000 / year", qualification: "HSC/A-Level with minimum GPA 3.0 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.5 for Masters programs.", subjects: ["Engineering", "Hospitality Management", "Computer Science", "Health Science", "Education"], documents: ["passport", "academic", "english_test", "bank_statement", "sop", "photo"], ranking: "QS #68", popular: false, levels: ["Honors", "Masters"] },
    { id: "uni_10", name: "Humboldt University of Berlin", country: "Europe", city: "Berlin, Germany", logo: "images/logo_Black.png", image: "images/europe_destination_1772687670147.png", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 900000, tuitionLabel: "৳9,00,000 - ৳15,00,000 / year (low/no tuition)", qualification: "HSC/A-Level with minimum GPA 3.5 plus 1-year Foundation/Studienkolleg for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.75 for Masters programs; Master's degree with research proposal for PhD.", subjects: ["Mechanical Engineering", "Economics", "Social Sciences", "Computer Science", "Public Health"], documents: ["passport", "academic", "english_test", "bank_statement", "sop"], ranking: "QS #120", popular: true, levels: ["Honors", "Masters", "PhD"] },
    { id: "uni_11", name: "University of Warsaw", country: "Europe", city: "Warsaw, Poland", logo: "images/logo_Black.png", image: "images/europe_destination_1772687670147.png", minAge: 17, maxAge: 40, minIELTS: 5.5, minBudgetBDT: 700000, tuitionLabel: "৳7,00,000 - ৳12,00,000 / year", qualification: "HSC/A-Level with minimum GPA 3.0 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.5 for Masters programs.", subjects: ["Business & Finance", "International Relations", "Computer Science", "Biotechnology", "Tourism"], documents: ["passport", "academic", "english_test", "bank_statement", "sop"], ranking: "QS #308", popular: false, levels: ["Honors", "Masters"] },
    { id: "uni_12", name: "Toronto Metropolitan University", country: "Canada", city: "Toronto", logo: "images/logo_Black.png", image: "images/canada/canada_sec_3.jpg", minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 1300000, tuitionLabel: "৳13,00,000 - ৳20,00,000 / year", qualification: "HSC/A-Level with minimum GPA 3.0 for Undergraduate/Honors; Bachelor's degree with minimum CGPA 2.5 for Masters programs.", subjects: ["Journalism", "Fashion Design", "IT Management", "Urban Planning", "Business Technology Management"], documents: ["passport", "academic", "english_test", "bank_statement", "sop", "photo"], ranking: "QS #601-650", popular: false, levels: ["Honors", "Masters"] }
  ];

  var BLOG_SEED = [
    {
      id: "post_1", type: "article", title: "5 Steps to a Winning Statement of Purpose",
      excerpt: "Your SOP can make or break your application. Here's exactly how our counselors help students craft one that stands out.",
      content: "A strong Statement of Purpose tells the admissions committee who you are, why you've chosen this program, and where you're headed. Start with a genuine hook, connect your academic background to your goals, research the specific program you're applying to, be honest about challenges you've overcome, and always end with a clear vision of your future. Our counselors review every SOP line by line before submission.",
      coverImage: "images/hero_student_campus.png", videoUrl: "", author: "Sadia Rahman", category: "Applications",
      published: true, createdAt: daysAgo(9), views: 482
    },
    {
      id: "post_2", type: "video", title: "Student Visa Interview: What to Expect",
      excerpt: "Watch our Head of Visa & Immigration walk through common interview questions and how to answer them confidently.",
      content: "In this video, Tanvir Ahmed breaks down the most common student visa interview questions for the USA, UK, and Canada, plus body language and document-readiness tips.",
      coverImage: "images/hero_students_1772687595270.png", videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ", author: "Tanvir Ahmed", category: "Visa Tips",
      published: true, createdAt: daysAgo(6), views: 915
    },
    {
      id: "post_3", type: "article", title: "Top Scholarships for Bangladeshi Students in 2026",
      excerpt: "A roundup of fully-funded and partial scholarships currently open for applications across our partner destinations.",
      content: "From Chevening to DAAD, Australia Awards to university-specific merit scholarships — we break down eligibility, deadlines, and how our team helps you apply with the strongest possible profile.",
      coverImage: "images/uk_destination_1772687702581.png", videoUrl: "", author: "Nusrat Jahan", category: "Scholarships",
      published: true, createdAt: daysAgo(12), views: 673
    },
    {
      id: "post_4", type: "event", title: 'Study Abroad Fair 2026 - Dhaka', excerpt: 'Meet university representatives, get a free profile evaluation and ask our counselors anything, all in one day.', content: 'Join us for our annual Study Abroad Fair. Talk face to face with representatives from partner universities in the UK, USA, Canada, Australia and Europe, get your profile evaluated on the spot, and learn about scholarships and visa requirements.\nEntry is free, but seats are limited, so please register early.',
      coverImage: "images/hero_students_1772687595270.png", videoUrl: "", author: "Edu Abroad Team", category: "Events",
      eventDate: "2026-11-14T11:00", location: "Dhaka, Bangladesh", ctaUrl: "Appointment-form.html", ctaLabel: "Reserve my seat",
      published: true, createdAt: daysAgo(2), views: 214
    },
    {
      id: "post_9", type: "event", title: 'Free IELTS Mock Test Day', excerpt: 'Sit a full-length IELTS mock test under real exam conditions and get your band score estimate with feedback.', content: 'Test your IELTS readiness before the real exam. You will sit all four modules, receive a band score estimate, and get one-to-one feedback from our trainer on what to improve.\nBring a valid ID and a pen. Seats are limited to 40 students.',
      coverImage: "images/canada_destination_1772687624868.png", videoUrl: "", author: "Edu Abroad Team", category: "Events",
      eventDate: "2026-11-28T10:00", location: "Edu Abroad Office, Dhaka", ctaUrl: "Appointment-form.html", ctaLabel: "Book a seat",
      published: true, createdAt: daysAgo(4), views: 167
    },
    {
      id: "post_10", type: "event", title: 'UK Universities Live Webinar', excerpt: 'Join an online session with UK admissions advisors and learn about courses, scholarships and the Graduate Route.', content: 'A live online Q&A about studying in the United Kingdom. Our advisors will cover entry requirements, tuition, scholarships, living costs and the student visa process, and answer your questions live.\nThe webinar link will be emailed after you register.',
      coverImage: "images/uk_destination_1772687702581.png", videoUrl: "", author: "Edu Abroad Team", category: "Events",
      eventDate: "2026-12-05T19:00", location: "Online (Zoom)", ctaUrl: "Appointment-form.html", ctaLabel: "Register for the webinar",
      published: true, createdAt: daysAgo(5), views: 121
    },
    {
      id: "post_5", type: "news", title: 'New Intake Dates Announced for 2027', excerpt: 'Applications are now open for the January and September 2027 intakes across our partner destinations.', content: 'We are happy to announce that applications are now open for the 2027 intakes. Our counselors are already booking profile evaluations, so if you are planning to study abroad next year, now is the best time to start your documents and shortlist your universities.',
      coverImage: "images/usa_destination_1772687609887.png", videoUrl: "", author: "Edu Abroad Team", category: "News",
      eventDate: "", location: "", ctaUrl: "Appointment-form.html", ctaLabel: "Book a free consultation",
      published: true, createdAt: daysAgo(1), views: 302
    },
    {
      id: "post_8", type: "news", title: 'We Have Opened a New Counseling Desk', excerpt: 'Students can now walk in for free profile evaluation and document checks, six days a week.', content: 'To make expert guidance easier to reach, we have opened a new counseling desk. Walk in for a free profile evaluation, a document check, or a quick chat about countries and courses that fit your budget.\nNo appointment is needed, but booking online saves you waiting time.',
      coverImage: "images/hero_student_campus.png", videoUrl: "", author: "Edu Abroad Team", category: "News",
      eventDate: "", location: "", ctaUrl: "Appointment-form.html", ctaLabel: "Book online",
      published: true, createdAt: daysAgo(3), views: 98
    },
    {
      id: "post_6", type: "story", title: "From Dhaka to Manchester: Rafi's Visa Success", excerpt: 'How Rafi got his UK student visa approved on the first attempt, and what he wishes he knew earlier.', content: 'Rafi came to us with a good academic record but no clear plan. Our team helped him shortlist universities, prepare his Statement of Purpose and practise for the credibility interview.\nWatch his story in the video and hear how he felt on the day the visa arrived.',
      coverImage: "images/uk_destination_1772687702581.png", videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw", author: "Rafi Hasan", category: "Success Stories",
      eventDate: "", location: "", ctaUrl: "", ctaLabel: "",
      published: true, createdAt: daysAgo(7), views: 540
    },
    {
      id: "post_11", type: "story", title: "Ayesha's Scholarship to Australia", excerpt: 'A first-generation student shares how she won a partial scholarship and settled into life in Sydney.', content: 'Ayesha did not think a scholarship was possible. With a stronger SOP, tidy documents and the right timing, she received an offer with a tuition reduction.\nHer advice to future students: start early, ask questions, and never stop at the first draft.',
      coverImage: "images/aus_destination_1772687687147.png", videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw", author: "Ayesha Siddiqua", category: "Success Stories",
      eventDate: "", location: "", ctaUrl: "", ctaLabel: "",
      published: true, createdAt: daysAgo(10), views: 389
    },
    {
      id: "post_12", type: "story", title: 'Canada Study Permit Approved in 3 Weeks', excerpt: 'Nabil on preparing his financial documents and what the visa officer actually asked.', content: 'Nabil had a strong profile but worried about his financial documents. We reorganised his bank statements, wrote a clear funding explanation, and prepared him for common questions.\nHis permit was approved in three weeks.',
      coverImage: "images/canada_destination_1772687624868.png", videoUrl: "", author: "Nabil Karim", category: "Success Stories",
      eventDate: "", location: "", ctaUrl: "", ctaLabel: "",
      published: true, createdAt: daysAgo(14), views: 256
    },
    {
      id: "post_7", type: "podcast", title: 'Edu Abroad Podcast: Choosing the Right Country', excerpt: 'A relaxed conversation on how to compare countries by budget, work rights and long-term goals.', content: 'In this episode our senior counselor talks about how to choose between the UK, Canada, Australia and Europe, and which questions to ask before you decide.\nThis is a demo audio clip. Replace it with your real episode link in the admin panel.',
      coverImage: "images/europe_destination_1772687670147.png", videoUrl: "media/demo-podcast.mp3", author: "Edu Abroad Team", category: "Podcast",
      eventDate: "", location: "", ctaUrl: "", ctaLabel: "",
      published: true, createdAt: daysAgo(8), views: 143
    },
    {
      id: "post_13", type: "podcast", title: 'Life as an International Student: Open Q&A', excerpt: 'Current students answer your questions about housing, part-time work, food and making friends abroad.', content: 'Three current students join us to talk honestly about the first semester abroad: finding housing, managing money, balancing work and study, and handling homesickness.',
      coverImage: "images/nz_destination_1772687718254.png", videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw", author: "Edu Abroad Team", category: "Podcast",
      eventDate: "", location: "", ctaUrl: "", ctaLabel: "",
      published: true, createdAt: daysAgo(11), views: 207
    },
    {
      id: "post_14", type: "podcast", title: 'IELTS Speaking: Tips From Our Trainer', excerpt: 'Simple habits that raise your speaking band in four weeks, explained by our IELTS trainer.', content: 'Our IELTS trainer explains how to structure Part 2 answers, practise pronunciation daily, and stay calm in the interview.\nAdd your episode link in the admin panel to play it here.',
      coverImage: "images/hero_students_1772687595270.png", videoUrl: "", author: "Edu Abroad Team", category: "Podcast",
      eventDate: "", location: "", ctaUrl: "", ctaLabel: "",
      published: true, createdAt: daysAgo(15), views: 88
    }
  ];

  function daysAgo(n) { return new Date(Date.now() - n * 864e5).toISOString(); }

  function uid(prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function nowISO() { return new Date().toISOString(); }

  function hash(str) {
    // NOT cryptographically secure — demo-only obfuscation for localStorage.
    var h = 0;
    for (var i = 0; i < str.length; i++) { h = (Math.imul(31, h) + str.charCodeAt(i)) | 0; }
    return "h" + h + "_" + btoa(unescape(encodeURIComponent(str))).slice(0, 12);
  }

  /* ---------------------------- DATA LAYER ---------------------------- */

  function readDB() {
    var raw = localStorage.getItem(DB_KEY);
    if (!raw) return seedDB();
    try {
      var db = JSON.parse(raw);
      if (!CLOUD && (!db.users || !db.users.length)) return seedDB();
      return ensureCollections(db);
    } catch (e) {
      return seedDB();
    }
  }

  function writeDB(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function blankDocuments() {
    return DOCUMENT_TYPES.map(function (t) {
      return { typeId: t.id, status: "not_uploaded", fileName: null, uploadedAt: null, note: "", sizeLabel: null };
    });
  }

  function seedDB() {
    if (CLOUD) {
      /* Google Sheets mode: never seed demo users or demo content - everything comes from the sheet. */
      var empty = {
        users: [], appointments: [], activityLog: [], payments: [], team: [], partners: [], blogPosts: [],
        universities: [], contactMessages: [], comments: [], companyStats: Object.assign({}, COMPANY_STATS_SEED), meta: {}
      };
      writeDB(empty);
      return empty;
    }
    var trialStart = new Date();
    var db = {
      users: [
        {
          id: uid("usr"),
          role: "admin",
          name: "Edu Abroad Admin",
          email: "admin@eduabroad.com",
          phone: "+880 1700-000000",
          passwordHash: hash("Admin@123"),
          plan: "premium",
          country: "N/A",
          destination: "N/A",
          createdAt: nowISO(),
          trialEndsAt: null,
          stageIndex: 0,
          documents: [],
          notifications: [],
          docCheckFreeUsed: false,
          docCheckCredits: 0
        },
        {
          id: uid("usr"),
          role: "client",
          name: "Opu Hasnat",
          email: "client@eduabroad.com",
          phone: "+880 1911-223344",
          passwordHash: hash("Client@123"),
          plan: "free",
          country: "Bangladesh",
          destination: "Canada",
          createdAt: nowISO(),
          trialEndsAt: new Date(trialStart.getTime() + PLANS.free.days * 86400000).toISOString(),
          stageIndex: 1,
          documents: blankDocuments().map(function (d, i) {
            if (i === 0) return Object.assign({}, d, { status: "verified", fileName: "passport_bio.pdf", uploadedAt: nowISO(), sizeLabel: "1.2 MB" });
            if (i === 1) return Object.assign({}, d, { status: "pending", fileName: "transcripts.pdf", uploadedAt: nowISO(), sizeLabel: "3.4 MB" });
            if (i === 2) return Object.assign({}, d, { status: "rejected", fileName: "ielts_result.jpg", uploadedAt: nowISO(), sizeLabel: "800 KB", note: "Image is blurry — please re-upload a clear scan." });
            return d;
          }),
          notifications: [
            { id: uid("ntf"), text: "Your IELTS result was rejected — please re-upload.", createdAt: nowISO(), read: false }
          ],
          docCheckFreeUsed: false,
          docCheckCredits: 0
        }
      ],
      appointments: [],
      activityLog: [],
      team: TEAM_SEED.slice(),
      partners: PARTNERS_SEED.slice(),
      blogPosts: BLOG_SEED.slice(),
      universities: UNIVERSITIES_SEED.slice(),
      contactMessages: [],
      comments: [],
      companyStats: Object.assign({}, COMPANY_STATS_SEED)
    };
    writeDB(db);
    return db;
  }

  function ensureCollections(db) {
    if (CLOUD) {
      ["users", "appointments", "activityLog", "payments", "team", "partners", "blogPosts", "universities", "contactMessages", "comments"].forEach(function (k) {
        if (!Array.isArray(db[k])) db[k] = [];
      });
      if (!db.companyStats) db.companyStats = Object.assign({}, COMPANY_STATS_SEED);
      if (!db.meta) db.meta = {};
      return db;
    }
    if (!db.comments) db.comments = [];
    if (!db.team) db.team = TEAM_SEED.slice();
    if (!db.partners) db.partners = PARTNERS_SEED.slice();
    if (!db.blogPosts) db.blogPosts = BLOG_SEED.slice();
    if ((db.blogSeedV || 0) < 2) {
      /* one-time: bring the new News / Event / Success Story / Podcast demo posts into browsers that already saved older data */
      var have = {};
      db.blogPosts.forEach(function (p) { have[p.id] = true; });
      BLOG_SEED.forEach(function (p) { if (!have[p.id]) db.blogPosts.push(p); });
      db.blogSeedV = 2;
    }
    if (!db.universities || !db.universities.length) db.universities = UNIVERSITIES_SEED.slice();
    if (!db.contactMessages) db.contactMessages = [];
    if (!db.companyStats) db.companyStats = Object.assign({}, COMPANY_STATS_SEED);
    if (db.users) {
      db.users.forEach(function (u) {
        if (typeof u.docCheckFreeUsed === "undefined") u.docCheckFreeUsed = false;
        if (typeof u.docCheckCredits === "undefined") u.docCheckCredits = 0;
      });
    }
    return db;
  }

  function saveUser(user) {
    var db = readDB();
    var idx = db.users.findIndex(function (u) { return u.id === user.id; });
    if (idx > -1) db.users[idx] = user;
    writeDB(db);
  }

  function log(db, text) {
    db.activityLog.unshift({ id: uid("log"), text: text, at: nowISO() });
    db.activityLog = db.activityLog.slice(0, 200);
  }

  /* ------------------------------ SESSION ------------------------------ */

  function setSession(userId, token) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: userId, token: token || "", at: nowISO() }));
  }
  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }
  function getSession() {
    var raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  /* ------------------------------- AUTH API ----------------------------- */

  var PROGRAM_LEVELS = ["Honors", "Masters", "PhD"];

  var EduAuth = {
    DOCUMENT_TYPES: DOCUMENT_TYPES,
    APPLICATION_STAGES: APPLICATION_STAGES,
    PLANS: PLANS,
    PROGRAM_LEVELS: PROGRAM_LEVELS,

    register: function (payload) {
      var db = readDB();
      var email = (payload.email || "").trim().toLowerCase();
      if (!email || !payload.password || !payload.name) {
        return { ok: false, error: "Please fill in all required fields." };
      }
      if (payload.password.length < 6) {
        return { ok: false, error: "Password must be at least 6 characters." };
      }
      var exists = db.users.some(function (u) { return u.email.toLowerCase() === email; });
      if (exists) {
        return { ok: false, error: "An account with this email already exists. Please log in instead." };
      }
      var plan = payload.plan === "premium" ? "premium" : "free";
      var user = {
        id: uid("usr"),
        role: "client",
        name: payload.name.trim(),
        email: email,
        phone: payload.phone || "",
        passwordHash: hash(payload.password),
        plan: plan,
        country: payload.country || "Bangladesh",
        destination: payload.destination || "Not decided yet",
        createdAt: nowISO(),
        trialEndsAt: plan === "free" ? new Date(Date.now() + PLANS.free.days * 86400000).toISOString() : null,
        stageIndex: 0,
        documents: blankDocuments(),
        notifications: [
          { id: uid("ntf"), text: "Welcome to Edu Abroad! Please upload your documents to begin verification.", createdAt: nowISO(), read: false }
        ],
        docCheckFreeUsed: false,
        docCheckCredits: 0
      };
      db.users.push(user);
      log(db, "New signup: " + user.name + " (" + user.email + ") on " + plan + " plan.");
      writeDB(db);
      setSession(user.id);
      return { ok: true, user: user };
    },

    login: function (email, password) {
      var db = readDB();
      email = (email || "").trim().toLowerCase();
      var user = db.users.find(function (u) { return u.email.toLowerCase() === email; });
      if (!user || user.passwordHash !== hash(password || "")) {
        return { ok: false, error: "Incorrect email or password." };
      }
      setSession(user.id);
      log(db, user.name + " logged in.");
      writeDB(db);
      return { ok: true, user: user };
    },

    logout: function () {
      clearSession();
    },

    currentUser: function () {
      var session = getSession();
      if (!session) return null;
      var db = readDB();
      return db.users.find(function (u) { return u.id === session.userId; }) || null;
    },

    requireRole: function (role, redirectTo) {
      var user = EduAuth.currentUser();
      if (!user || (role && user.role !== role)) {
        window.location.href = redirectTo || "login.html";
        return null;
      }
      return user;
    },

    updateProfile: function (userId, patch) {
      var db = readDB();
      var user = db.users.find(function (u) { return u.id === userId; });
      if (!user) return { ok: false };
      Object.assign(user, patch);
      writeDB(db);
      return { ok: true, user: user };
    },

    upgradePlan: function (userId, planId) {
      var db = readDB();
      var user = db.users.find(function (u) { return u.id === userId; });
      if (!user) return { ok: false };
      user.plan = planId;
      user.trialEndsAt = planId === "free" ? new Date(Date.now() + PLANS.free.days * 86400000).toISOString() : null;
      user.notifications.unshift({ id: uid("ntf"), text: "Your plan was updated to " + PLANS[planId].name + ".", createdAt: nowISO(), read: false });
      log(db, user.name + " changed plan to " + planId + ".");
      writeDB(db);
      return { ok: true, user: user };
    },

    uploadDocument: function (userId, typeId, fileName, sizeLabel) {
      if (fileName && typeof fileName === "object") { sizeLabel = fileName.sizeLabel; fileName = fileName.fileName; }
      var db = readDB();
      var user = db.users.find(function (u) { return u.id === userId; });
      if (!user) return { ok: false };
      var doc = user.documents.find(function (d) { return d.typeId === typeId; });
      if (!doc) return { ok: false };
      doc.status = "pending";
      doc.fileName = fileName;
      doc.sizeLabel = sizeLabel || null;
      doc.uploadedAt = nowISO();
      doc.note = "";
      log(db, user.name + " uploaded " + typeId + " (" + fileName + ").");
      writeDB(db);
      return { ok: true, user: user };
    },

    reviewDocument: function (userId, typeId, decision, note) {
      var db = readDB();
      var user = db.users.find(function (u) { return u.id === userId; });
      if (!user) return { ok: false };
      var doc = user.documents.find(function (d) { return d.typeId === typeId; });
      if (!doc) return { ok: false };
      doc.status = decision; // 'verified' | 'rejected'
      doc.note = note || "";
      user.notifications.unshift({
        id: uid("ntf"),
        text: decision === "verified"
          ? "Your document \"" + typeId + "\" has been verified."
          : "Your document \"" + typeId + "\" was rejected: " + (note || "Please re-upload."),
        createdAt: nowISO(),
        read: false
      });
      log(db, "Admin marked " + typeId + " for " + user.name + " as " + decision + ".");
      writeDB(db);
      return { ok: true, user: user };
    },

    setStage: function (userId, stageIndex) {
      var db = readDB();
      var user = db.users.find(function (u) { return u.id === userId; });
      if (!user) return { ok: false };
      user.stageIndex = stageIndex;
      log(db, "Admin moved " + user.name + " to stage: " + APPLICATION_STAGES[stageIndex]);
      writeDB(db);
      return { ok: true, user: user };
    },

    allClients: function () {
      return readDB().users.filter(function (u) { return u.role === "client"; });
    },

    activityLog: function () {
      return readDB().activityLog;
    },

    bookAppointment: function (payload) {
      var db = readDB();
      var appt = Object.assign({ id: uid("apt"), createdAt: nowISO(), status: "new" }, payload);
      db.appointments.unshift(appt);
      log(db, "New appointment request from " + (payload.name || "guest") + ".");
      writeDB(db);
      return appt;
    },

    allAppointments: function () {
      return readDB().appointments;
    },

    /* ---------------- Comments (reusable across any page) ----------------
     * pageId identifies which page/post the comment belongs to, e.g. "home-hero".
     * Comments show instantly; the admin dashboard can hide or delete them.
     */
    submitComment: function (payload) {
      var db = readDB();
      var comment = Object.assign({ id: uid("cmt"), createdAt: nowISO(), approved: true, rating: null }, payload);
      db.comments.unshift(comment);
      log(db, "New comment on \"" + (payload.pageTitle || payload.pageId || "site") + "\" from " + (payload.name || "guest") + ".");
      writeDB(db);
      return comment;
    },
    commentsForPage: function (pageId) {
      return readDB().comments
        .filter(function (c) { return c.pageId === pageId && c.approved !== false; })
        .sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    },
    allComments: function () {
      return readDB().comments;
    },
    setCommentApproved: function (commentId, approved) {
      var db = readDB();
      var c = db.comments.find(function (x) { return x.id === commentId; });
      if (!c) return { ok: false };
      c.approved = approved;
      writeDB(db);
      return { ok: true, comment: c };
    },
    deleteComment: function (commentId) {
      var db = readDB();
      db.comments = db.comments.filter(function (x) { return x.id !== commentId; });
      writeDB(db);
      return { ok: true };
    },

    trialDaysLeft: function (user) {
      if (!user || user.plan !== "free" || !user.trialEndsAt) return null;
      var diff = new Date(user.trialEndsAt).getTime() - Date.now();
      return Math.max(0, Math.ceil(diff / 86400000));
    },

    resetDemoData: function () {
      localStorage.removeItem(DB_KEY);
      localStorage.removeItem(SESSION_KEY);
      readDB();
    },

    /* ------------------------------ ALL USERS / STATS ------------------------------ */

    allUsers: function () {
      return readDB().users;
    },

    deleteUser: function (userId) {
      var db = readDB();
      var user = db.users.find(function (u) { return u.id === userId; });
      if (!user) return { ok: false };
      db.users = db.users.filter(function (u) { return u.id !== userId; });
      log(db, "Admin deleted user: " + user.name + " (" + user.email + ").");
      writeDB(db);
      return { ok: true };
    },

    dailyStats: function (days) {
      days = days || 14;
      var db = readDB();
      var buckets = [];
      var map = {};
      for (var i = days - 1; i >= 0; i--) {
        var d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - i);
        var key = d.toISOString().slice(0, 10);
        var bucket = { date: key, label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), newUsers: 0, revenue: 0 };
        buckets.push(bucket);
        map[key] = bucket;
      }
      db.users.forEach(function (u) {
        var key = (u.createdAt || '').slice(0, 10);
        if (map[key]) {
          map[key].newUsers += 1;
          if (u.plan === 'premium') map[key].revenue += PLANS.premium.price;
        }
      });
      return buckets;
    },

    totalRevenue: function () {
      var db = readDB();
      var premiumCount = db.users.filter(function (u) { return u.plan === 'premium'; }).length;
      return premiumCount * PLANS.premium.price;
    },

    /* ------------------------------ COMPANY PROFILE ------------------------------ */

    companyStats: function () {
      return readDB().companyStats;
    },
    updateCompanyStats: function (patch) {
      var db = readDB();
      Object.assign(db.companyStats, patch);
      writeDB(db);
      return { ok: true, stats: db.companyStats };
    },

    /* ---------------------------------- TEAM ---------------------------------- */

    allTeam: function () {
      return readDB().team.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    },
    getTeamMember: function (id) {
      return readDB().team.find(function (t) { return t.id === id; }) || null;
    },
    addTeamMember: function (payload) {
      var db = readDB();
      var member = Object.assign({
        id: uid("emp"), name: "", designation: "", department: "", since: new Date().getFullYear(),
        isPartner: false, bio: "", photo: "images/Edu-Abroad-Logo.png", linkedin: "#", order: db.team.length + 1
      }, payload);
      db.team.push(member);
      log(db, "Admin added team member: " + member.name + ".");
      writeDB(db);
      return { ok: true, member: member };
    },
    updateTeamMember: function (id, patch) {
      var db = readDB();
      var member = db.team.find(function (t) { return t.id === id; });
      if (!member) return { ok: false };
      Object.assign(member, patch);
      log(db, "Admin updated team member: " + member.name + ".");
      writeDB(db);
      return { ok: true, member: member };
    },
    deleteTeamMember: function (id) {
      var db = readDB();
      db.team = db.team.filter(function (t) { return t.id !== id; });
      writeDB(db);
      return { ok: true };
    },

    /* --------------------------------- PARTNERS -------------------------------- */

    allPartners: function () {
      return readDB().partners;
    },
    addPartner: function (payload) {
      var db = readDB();
      var partner = Object.assign({ id: uid("ptn"), name: "", country: "", logo: "images/Edu-Abroad-Logo.png" }, payload);
      db.partners.push(partner);
      writeDB(db);
      return { ok: true, partner: partner };
    },
    deletePartner: function (id) {
      var db = readDB();
      db.partners = db.partners.filter(function (p) { return p.id !== id; });
      writeDB(db);
      return { ok: true };
    },

    /* ----------------------------------- BLOG ----------------------------------- */

    allBlogPosts: function (publishedOnly) {
      var posts = readDB().blogPosts.slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
      if (publishedOnly) posts = posts.filter(function (p) { return p.published; });
      return posts;
    },
    getBlogPost: function (id) {
      return readDB().blogPosts.find(function (p) { return p.id === id; }) || null;
    },
    addBlogPost: function (payload) {
      var db = readDB();
      var post = Object.assign({
        id: uid("post"), type: "article", title: "", excerpt: "", content: "", coverImage: "images/hero_student_campus.png",
        videoUrl: "", author: "Edu Abroad Team", category: "General", eventDate: "", location: "", ctaUrl: "", ctaLabel: "", published: true, createdAt: nowISO(), views: 0
      }, payload);
      db.blogPosts.unshift(post);
      log(db, "Admin published a new " + post.type + ": \"" + post.title + "\".");
      writeDB(db);
      return { ok: true, post: post };
    },
    updateBlogPost: function (id, patch) {
      var db = readDB();
      var post = db.blogPosts.find(function (p) { return p.id === id; });
      if (!post) return { ok: false };
      Object.assign(post, patch);
      log(db, "Admin updated post: \"" + post.title + "\".");
      writeDB(db);
      return { ok: true, post: post };
    },
    deleteBlogPost: function (id) {
      var db = readDB();
      db.blogPosts = db.blogPosts.filter(function (p) { return p.id !== id; });
      writeDB(db);
      return { ok: true };
    },
    incrementBlogViews: function (id) {
      var db = readDB();
      var post = db.blogPosts.find(function (p) { return p.id === id; });
      if (post) { post.views = (post.views || 0) + 1; writeDB(db); }
    },

    /* ------------------------------ UNIVERSITIES / ELIGIBILITY ------------------------------ */

    DOCUMENT_TYPES_MAP: (function () {
      var m = {};
      DOCUMENT_TYPES.forEach(function (t) { m[t.id] = t.label; });
      return m;
    })(),

    allUniversities: function () {
      var db = readDB();
      return db.universities.slice();
    },
    getUniversity: function (id) {
      var db = readDB();
      return db.universities.find(function (u) { return u.id === id; }) || null;
    },
    addUniversity: function (payload) {
      var db = readDB();
      var uni = Object.assign({
        id: uid("uni"),
        name: "", country: "", city: "", logo: "images/logo_Black.png",
        image: "images/Edu-Abroad-Logo.png",
        minAge: 17, maxAge: 40, minIELTS: 6.0, minBudgetBDT: 0,
        tuitionLabel: "", qualification: "", subjects: [], documents: [], ranking: "", popular: false, levels: []
      }, payload);
      db.universities.push(uni);
      log(db, "Admin added a new university: \"" + uni.name + "\".");
      writeDB(db);
      return { ok: true, university: uni };
    },
    updateUniversity: function (id, patch) {
      var db = readDB();
      var uni = db.universities.find(function (u) { return u.id === id; });
      if (!uni) return { ok: false, error: "University not found." };
      Object.assign(uni, patch);
      log(db, "Admin updated university: \"" + uni.name + "\".");
      writeDB(db);
      return { ok: true, university: uni };
    },
    deleteUniversity: function (id) {
      var db = readDB();
      var uni = db.universities.find(function (u) { return u.id === id; });
      db.universities = db.universities.filter(function (u) { return u.id !== id; });
      if (uni) log(db, "Admin removed university: \"" + uni.name + "\".");
      writeDB(db);
      return { ok: true };
    },
    // Returns eligible universities sorted by best-fit (closest IELTS/budget match first).
    matchUniversities: function (filters) {
      filters = filters || {};
      var age = filters.age != null ? Number(filters.age) : null;
      var ielts = filters.ielts != null ? Number(filters.ielts) : null;
      var budget = filters.budget != null ? Number(filters.budget) : null;
      var country = filters.country || "";
      var level = filters.level || "";
      var subject = (filters.subject || "").trim().toLowerCase();
      var db = readDB();
      var list = db.universities.filter(function (u) {
        if (age != null && !isNaN(age) && (age < u.minAge || age > u.maxAge)) return false;
        if (ielts != null && !isNaN(ielts) && ielts < u.minIELTS) return false;
        if (budget != null && !isNaN(budget) && budget < u.minBudgetBDT) return false;
        if (country && u.country !== country) return false;
        if (level && (u.levels || []).indexOf(level) === -1) return false;
        if (subject) {
          var hasSubject = (u.subjects || []).some(function (s) { return s.toLowerCase().indexOf(subject) > -1; });
          if (!hasSubject) return false;
        }
        return true;
      });
      list.sort(function (a, b) {
        if (a.popular !== b.popular) return a.popular ? -1 : 1;
        return a.minIELTS - b.minIELTS;
      });
      return list;
    },
    // All distinct subjects/programs across every partner university — used to
    // power the "Field of Study" search/autocomplete on the Eligibility Checker.
    allSubjects: function () {
      var db = readDB();
      var set = {};
      db.universities.forEach(function (u) {
        (u.subjects || []).forEach(function (s) { set[s] = true; });
      });
      return Object.keys(set).sort();
    },

    /* ---------------------------- DOCUMENT CHECK (PAYWALL) ---------------------------- */
    // Access rules:
    //  - admin role: always unlimited, free.
    //  - premium plan: always unlimited, free.
    //  - free plan: 1 free check ever, then ৳100 unlocks a bundle of 4 more checks.
    //  - Viewing a completed result/report is ALWAYS free — payment is only
    //    required to run a brand-new cross-check, never to see past results.
    DOC_CHECK_PRICE_BDT: 100,
    DOC_CHECK_BUNDLE_SIZE: 4,

    docCheckStatus: function (userId) {
      var db = readDB();
      var u = db.users.find(function (x) { return x.id === userId; });
      if (!u) return { ok: false };
      var unlimited = u.role === "admin" || u.plan === "premium";
      return {
        ok: true,
        unlimited: unlimited,
        freeAvailable: !unlimited && !u.docCheckFreeUsed,
        credits: u.docCheckCredits || 0,
        canRun: unlimited || !u.docCheckFreeUsed || (u.docCheckCredits || 0) > 0,
        price: this.DOC_CHECK_PRICE_BDT
      };
    },
    // Call this right before running a cross-check. Consumes the free check or one paid
    // credit. Returns { ok:false, needPayment:true } if nothing is left to consume.
    consumeDocCheck: function (userId) {
      var db = readDB();
      var u = db.users.find(function (x) { return x.id === userId; });
      if (!u) return { ok: false, error: "User not found." };
      var unlimited = u.role === "admin" || u.plan === "premium";
      if (unlimited) {
        return { ok: true, unlimited: true };
      }
      if (!u.docCheckFreeUsed) {
        u.docCheckFreeUsed = true;
        log(db, u.name + " used their free document check.");
        writeDB(db);
        return { ok: true, usedFree: true };
      }
      if ((u.docCheckCredits || 0) > 0) {
        u.docCheckCredits -= 1;
        log(db, u.name + " used a paid document check credit.");
        writeDB(db);
        return { ok: true, usedCredit: true, remainingCredits: u.docCheckCredits };
      }
      return { ok: false, needPayment: true, price: this.DOC_CHECK_PRICE_BDT };
    },
    // Simulated ৳100 payment (bKash/Nagad style) that unlocks a bundle of 4 more checks.
    payForDocCheck: function (userId) {
      var db = readDB();
      var u = db.users.find(function (x) { return x.id === userId; });
      if (!u) return { ok: false, error: "User not found." };
      u.docCheckCredits = (u.docCheckCredits || 0) + this.DOC_CHECK_BUNDLE_SIZE;
      log(db, u.name + " paid ৳" + this.DOC_CHECK_PRICE_BDT + " to unlock " + this.DOC_CHECK_BUNDLE_SIZE + " more document checks.");
      writeDB(db);
      return { ok: true, credits: u.docCheckCredits, added: this.DOC_CHECK_BUNDLE_SIZE };
    },

    /* ---------------------- DOCUMENT CHECK RESULT HISTORY (PORTAL CARDS) ---------------------- */
    // Every completed cross-check is logged here (see document-check.html) so it can be
    // shown as a card inside the client portal. Each entry starts locked; paying the
    // ৳100 report fee (or already being Premium/Admin) unlocks the full breakdown.
    docCheckHistory: function (userId) {
      try {
        var list = JSON.parse(localStorage.getItem("verifyHistory_" + userId) || "[]");
        // Viewing past results is always free — never gate a report behind payment.
        return list.map(function (item) { item.unlocked = true; return item; });
      } catch (e) {
        return [];
      }
    },
    saveDocCheckHistory: function (userId, list) {
      try {
        localStorage.setItem("verifyHistory_" + userId, JSON.stringify(list));
        return true;
      } catch (e) {
        return false;
      }
    },
    // Marks one result as unlocked (called after a successful bKash/Nagad payment confirmation).
    unlockDocCheckResult: function (userId, resultId) {
      var list = this.docCheckHistory(userId);
      var found = false;
      list = list.map(function (item) {
        if (item.id === resultId) { found = true; item.unlocked = true; }
        return item;
      });
      if (found) {
        this.saveDocCheckHistory(userId, list);
        var db = readDB();
        var u = db.users.find(function (x) { return x.id === userId; });
        if (u) log(db, u.name + " paid ৳" + this.DOC_CHECK_PRICE_BDT + " to unlock a document check report.");
        writeDB(db);
      }
      return { ok: found };
    },

    /* --------------------------------- CONTACT ---------------------------------- */

    submitContactMessage: function (payload) {
      var db = readDB();
      var msg = Object.assign({ id: uid("msg"), createdAt: nowISO(), status: "new" }, payload);
      db.contactMessages.unshift(msg);
      log(db, "New contact message from " + (payload.name || "guest") + ".");
      writeDB(db);
      return { ok: true, message: msg };
    },
    allContactMessages: function () {
      return readDB().contactMessages;
    }
  };

  window.EduAuth = EduAuth;

  /* =========================================================================
   * GOOGLE SHEETS LAYER (only active when SHEETS_API_URL is set)
   * -------------------------------------------------------------------------
   * - Reads: the page renders instantly from the local cache, then fresh data
   *   is fetched from the sheet; if something changed the page reloads once.
   * - Writes: applied locally first (so the UI is instant), then sent to the
   *   sheet through an outbox that retries until the server confirms.
   * - Login / register / admin rights are decided by the server, never here.
   * ========================================================================= */
  EduAuth.cloud = CLOUD;
  EduAuth.sheetsUrl = SHEETS_API_URL;
  if (!CLOUD) {
    /* demo mode already has an admin account, so the one-time admin sign-up is always closed */
    EduAuth.adminSetupInfo = function () { return Promise.resolve({ open: false, needsCode: false, demo: true }); };
    EduAuth.registerAdmin = function () { return Promise.resolve({ ok: false, error: "Demo mode: the admin account already exists." }); };
  }

  if (CLOUD) (function () {
    var OUTBOX_KEY = DB_KEY + "_outbox";
    var state = { lastError: "" };
    var MAX_UPLOAD = 8 * 1024 * 1024;
    var NO_RELOAD = /^(login|signup|Appointment-form|appointment|document-check)\.html$/i;
    var page = (location.pathname.split("/").pop() || "index.html");

    /* ---------- network ---------- */
    function parse(r) {
      return r.text().then(function (t) {
        try { return JSON.parse(t); } catch (e) { state.lastError = "The Google Sheet backend did not answer correctly. Check the Web App deployment (Who has access: Anyone)."; throw new Error("not-json"); }
      });
    }
    function token() { var s = getSession(); return (s && s.token) || ""; }
    function post(action, payload) {
      var body = JSON.stringify(Object.assign({ action: action, token: token() }, payload || {}));
      // text/plain keeps this a "simple" request, so the browser does not send a CORS preflight (Apps Script cannot answer one)
      return fetch(SHEETS_API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body, redirect: "follow" }).then(parse);
    }
    function get(query) {
      return fetch(SHEETS_API_URL + (SHEETS_API_URL.indexOf("?") > -1 ? "&" : "?") + query, { redirect: "follow" }).then(parse);
    }

    /* ---------- outbox (retry queue for writes) ---------- */
    function outRead() { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]"); } catch (e) { return []; } }
    function outWrite(l) { try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(l)); } catch (e) { /* storage full: nothing more we can do */ } }
    var flushTimer = null, flushing = false;
    function queue(action, payload, key) {
      var l = outRead();
      if (key) l = l.filter(function (x) { return x.key !== key; });
      l.push({ id: uid("op"), action: action, payload: payload || {}, key: key || null });
      outWrite(l);
      flushSoon(40);
    }
    function flushSoon(ms) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms == null ? 40 : ms); }
    function flush() {
      if (flushing) return Promise.resolve();
      if (!outRead().length) return Promise.resolve();
      flushing = true;
      function next() {
        var list = outRead();
        if (!list.length) { flushing = false; return Promise.resolve(); }
        var item = list[0];
        return post(item.action, Object.assign({}, item.payload, { opId: item.id })).then(function (res) {
          if (res && res.error === "unauthorized") { state.lastError = "Please log in again so your changes can be saved."; flushing = false; return; }
          if (res && res.ok === false) { state.lastError = String(res.error || "The server rejected a change."); console.warn("[EduAuth] server rejected", item.action, res.error); }
          else state.lastError = "";
          outWrite(outRead().filter(function (x) { return x.id !== item.id; }));
          return next();
        });
      }
      return next().catch(function () { flushing = false; flushSoon(15000); });
    }

    /* ---------- helpers ---------- */
    function replaceUser(db, user) {
      var i = db.users.findIndex(function (u) { return u.id === user.id; });
      if (i > -1) db.users[i] = user; else db.users.push(user);
    }
    function sig(db) {
      var c = Object.assign({}, db); delete c.meta;
      return JSON.stringify(c, function (k, v) { return (k === "views" || k === "activityLog" || k === "payments") ? undefined : v; });
    }
    function purgePrivate() {
      var db = readDB();
      db.users = []; db.appointments = []; db.contactMessages = []; db.activityLog = []; db.payments = [];
      db.blogPosts = db.blogPosts.filter(function (p) { return p.published !== false; });
      db.comments = db.comments.filter(function (c) { return c.approved !== false; });
      writeDB(db);
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf("verifyHistory_") === 0) localStorage.removeItem(k); });
    }

    /* ---------- reading from the sheet ---------- */
    function mergeHistory(userId, serverList) {
      if (!Array.isArray(serverList)) return;
      var local = []; try { local = JSON.parse(localStorage.getItem("verifyHistory_" + userId) || "[]"); } catch (e) { /* ignore */ }
      var seen = {}, merged = [];
      local.concat(serverList).forEach(function (h) { if (h && h.id && !seen[h.id]) { seen[h.id] = 1; merged.push(h); } });
      localStorage.setItem("verifyHistory_" + userId, JSON.stringify(merged));
    }
    function syncPrivate() {
      if (!token()) return Promise.resolve();
      var cu = EduAuth.currentUser();
      var wantsAdmin = cu && cu.role === "admin";
      return post(wantsAdmin ? "adminData" : "me").then(function (res) {
        if (res && res.error === "unauthorized") { sessionExpired(); return; }
        if (!res || res.ok === false) return;
        var db = readDB();
        if (wantsAdmin) {
          db.users = res.users; db.appointments = res.appointments; db.contactMessages = res.contactMessages;
          db.comments = res.comments; db.blogPosts = res.blogPosts; db.activityLog = res.activityLog; db.payments = res.payments;
          writeDB(db);
          Object.keys(res.docChecks || {}).forEach(function (id) { localStorage.setItem("verifyHistory_" + id, JSON.stringify(res.docChecks[id] || [])); });
        } else {
          replaceUser(db, res.user); writeDB(db);
          mergeHistory(res.user.id, res.history);
          if (res.user.role === "admin") return syncPrivate();     // session was restored without a cached user
        }
      });
    }
    function sessionExpired() {
      EduAuth.logout();
      if (/dashboard/i.test(page)) location.href = "login.html";
    }
    var syncing = null;
    function sync() {
      if (syncing) return syncing;
      syncing = flush().then(function () {
        if (outRead().length) return false;                      // unsent local changes: do not overwrite them yet
        var before = sig(readDB());
        return get("action=public").then(function (pub) {
          if (!pub || pub.ok === false) throw new Error("public");
          var db = readDB();
          ["blogPosts", "team", "partners", "universities", "comments"].forEach(function (k) { if (Array.isArray(pub[k])) db[k] = pub[k]; });
          if (pub.companyProfile) db.companyStats = Object.assign({}, COMPANY_STATS_SEED, pub.companyProfile);
          db.meta = { syncedAt: Date.now(), counts: pub.counts || null };
          writeDB(db);
          return syncPrivate();
        }).then(function () { state.lastError = state.lastError && /log in again/.test(state.lastError) ? state.lastError : ""; return sig(readDB()) !== before; });
      }).catch(function (e) {
        if (!state.lastError) state.lastError = "Could not reach the Google Sheet backend. Showing saved data.";
        return false;
      }).then(function (changed) { syncing = null; return changed; });
      return syncing;
    }
    function reveal() { document.documentElement.style.visibility = ""; }
    function autoRefresh(changed) {
      reveal();
      if (!changed || NO_RELOAD.test(page)) return;
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;     // never reload while someone is typing
      if (window.performance && performance.now() > 20000) return;
      var last = Number(sessionStorage.getItem("edu_reload_at") || 0);
      if (Date.now() - last < 8000) return;                               // loop guard
      sessionStorage.setItem("edu_reload_at", String(Date.now()));
      location.reload();
    }

    /* ---------- login / register (decided by the server) ---------- */
    function authCall(action, payload) {
      return post(action, payload).then(function (res) {
        if (!res || res.ok === false) return { ok: false, error: (res && res.error) || "Something went wrong. Please try again." };
        var db = readDB(); replaceUser(db, res.user); writeDB(db);
        setSession(res.user.id, res.token);
        var more = res.user.role === "admin" ? syncPrivate() : Promise.resolve();
        return more.then(function () { flushSoon(200); return { ok: true, user: res.user }; });
      }, function () {
        return { ok: false, error: "Could not reach the server. Please check your internet connection and try again." };
      });
    }
    EduAuth.register = function (payload) {
      payload = payload || {};
      if (!(payload.email || "").trim() || !payload.password || !payload.name) return Promise.resolve({ ok: false, error: "Please fill in all required fields." });
      if (payload.password.length < 6) return Promise.resolve({ ok: false, error: "Password must be at least 6 characters." });
      return authCall("register", { name: payload.name, email: payload.email, password: payload.password, phone: payload.phone, country: payload.country, destination: payload.destination, plan: payload.plan });
    };
    EduAuth.login = function (email, password) { return authCall("login", { email: email, password: password }); };
    /* One-time admin sign-up. The server accepts it ONLY while the sheet has no admin at all. */
    EduAuth.adminSetupInfo = function () {
      return get("action=ping").then(function (j) {
        return (j && j.ok) ? { open: !!j.adminSetupOpen, needsCode: !!j.needsSetupCode } : null;
      }, function () { return null; });
    };
    EduAuth.registerAdmin = function (payload) {
      payload = payload || {};
      if (!payload.name || !(payload.email || "").trim()) return Promise.resolve({ ok: false, error: "Please fill in your name and email." });
      if (!payload.password || payload.password.length < 8) return Promise.resolve({ ok: false, error: "Use a password of at least 8 characters." });
      return authCall("registerAdmin", { name: payload.name, email: payload.email, phone: payload.phone, password: payload.password, setupCode: payload.setupCode });
    };
    var plainLogout = EduAuth.logout;
    EduAuth.logout = function () { plainLogout(); purgePrivate(); };

    /* ---------- writes: local first, then queued for the sheet ---------- */
    function hook(name, fn) {
      var orig = EduAuth[name];
      if (typeof orig !== "function") return;
      EduAuth[name] = function () {
        var args = Array.prototype.slice.call(arguments);
        var res = orig.apply(EduAuth, args);
        try { if (!(res && res.ok === false)) fn(args, res); } catch (e) { console.warn("[EduAuth] could not queue", name, e); }
        return res;
      };
    }
    function upsert(coll, row) { queue("upsert", { coll: coll, row: row }); }
    function remove(coll, id) { queue("remove", { coll: coll, id: id }); }

    hook("updateProfile", function (a) { queue("updateProfile", { userId: a[0], patch: a[1] }); });
    hook("upgradePlan", function (a) { queue("upgradePlan", { userId: a[0], planId: a[1] }); });
    hook("reviewDocument", function (a) { queue("reviewDocument", { userId: a[0], typeId: a[1], decision: a[2], note: a[3] || "" }); });
    hook("setStage", function (a) { queue("setStage", { userId: a[0], stageIndex: a[1] }); });
    hook("deleteUser", function (a) { queue("deleteUser", { userId: a[0] }); });
    hook("bookAppointment", function (a, res) { queue("bookAppointment", { row: res }); });
    hook("submitContactMessage", function (a, res) { queue("submitContactMessage", { row: res.message }); });
    hook("submitComment", function (a, res) { queue("submitComment", { row: res }); });
    hook("incrementBlogViews", function (a) { queue("viewPost", { id: a[0] }); });
    hook("addBlogPost", function (a, res) { upsert("blogPosts", res.post); });
    hook("updateBlogPost", function (a, res) { upsert("blogPosts", res.post); });
    hook("deleteBlogPost", function (a) { remove("blogPosts", a[0]); });
    hook("addTeamMember", function (a, res) { upsert("team", res.member); });
    hook("updateTeamMember", function (a, res) { upsert("team", res.member); });
    hook("deleteTeamMember", function (a) { remove("team", a[0]); });
    hook("addPartner", function (a, res) { upsert("partners", res.partner); });
    hook("deletePartner", function (a) { remove("partners", a[0]); });
    hook("addUniversity", function (a, res) { upsert("universities", res.university); });
    hook("updateUniversity", function (a, res) { upsert("universities", res.university); });
    hook("deleteUniversity", function (a) { remove("universities", a[0]); });
    hook("updateCompanyStats", function (a, res) { queue("setCompanyProfile", { values: res.stats }); });
    hook("setCommentApproved", function (a) { upsert("comments", { id: a[0], approved: !!a[1] }); });
    hook("deleteComment", function (a) { remove("comments", a[0]); });
    hook("consumeDocCheck", function (a, res) { if (res.ok && !res.unlimited) queue("consumeDocCheck", {}); });
    hook("payForDocCheck", function () { queue("payForDocCheck", {}); });
    hook("saveDocCheckHistory", function (a) { queue("saveDocCheckHistory", { userId: a[0], list: a[1] }, "dch:" + a[0]); });

    /* document upload: the file itself goes to Google Drive, the details go to the Users tab */
    var plainUpload = EduAuth.uploadDocument;
    EduAuth.uploadDocument = function (userId, typeId, fileName, sizeLabel, file) {
      var meta = (fileName && typeof fileName === "object") ? fileName : { fileName: fileName, sizeLabel: sizeLabel, file: file };
      var f = meta.file;
      if (f && f.size > MAX_UPLOAD) { alert("This file is too large. Please upload a file under 8 MB."); return { ok: false, error: "File too large" }; }
      var res = plainUpload.call(EduAuth, userId, typeId, meta.fileName, meta.sizeLabel);
      if (!res || !res.ok) return res;
      var undo = function (msg) {
        var db = readDB(), u = db.users.find(function (x) { return x.id === userId; });
        var d = u && u.documents.find(function (x) { return x.typeId === typeId; });
        if (d) { d.status = "not_uploaded"; d.fileName = null; d.uploadedAt = null; d.sizeLabel = null; writeDB(db); }
        alert(msg || "Upload failed. Please check your internet connection and try again.");
        location.reload();
      };
      if (!(window.Blob && f instanceof Blob)) { queue("uploadDocument", { typeId: typeId, fileName: meta.fileName, sizeLabel: meta.sizeLabel }); return res; }
      var reader = new FileReader();
      reader.onload = function () {
        var b64 = String(reader.result).split(",")[1] || "";
        post("uploadDocument", { typeId: typeId, fileName: meta.fileName, sizeLabel: meta.sizeLabel, mime: f.type, fileData: b64, opId: uid("up") }).then(function (r) {
          if (r && r.ok && r.user) { var db = readDB(); replaceUser(db, r.user); writeDB(db); }
          else if (r && r.error === "unauthorized") { sessionExpired(); }
          else undo(r && r.error);
        }, function () { undo(); });
      };
      reader.onerror = function () { undo("Could not read that file."); };
      reader.readAsDataURL(f);
      return res;
    };

    /* ---------- public helpers for pages ---------- */
    EduAuth.cloudStatus = function () {
      var db = readDB();
      return { cloud: true, pending: outRead().length, lastError: state.lastError, syncedAt: (db.meta && db.meta.syncedAt) || 0, counts: (db.meta && db.meta.counts) || null };
    };
    EduAuth.refresh = function () { return sync().then(autoRefresh); };
    /* Admin: copies the built-in demo blog posts, team, partners and universities into an empty sheet (never overwrites). */
    EduAuth.importDemoContent = function () {
      return post("importSeed", { blogPosts: BLOG_SEED, team: TEAM_SEED, partners: PARTNERS_SEED, universities: UNIVERSITIES_SEED, companyProfile: COMPANY_STATS_SEED }).then(function (res) {
        if (!res || res.ok === false) throw new Error((res && res.error) || "Import failed");
        return res;
      });
    };

    /* ---------- start ---------- */
    var firstVisit = !(readDB().meta && readDB().meta.syncedAt);
    if (firstVisit && !NO_RELOAD.test(page)) {
      document.documentElement.style.visibility = "hidden";      // do not flash an empty page before the first data arrives
      setTimeout(reveal, 6000);
    }
    EduAuth.ready = sync().then(function (changed) { autoRefresh(changed); return changed; });
    window.addEventListener("online", function () { flushSoon(0); });
    flushSoon(1000);
  })();

  /* =========================================================================
   * EduPayment — a shared bKash / Nagad "Send Money" checkout modal.
   * -------------------------------------------------------------------------
   * There is no real payment gateway wired up here (this whole site runs
   * without a backend — see the file header). What this DOES do for real:
   * it dials the official bKash (*247#) / Nagad (*167#) USSD "Send Money"
   * menu on the customer's own phone via a tel: link, and shows the exact
   * number + amount to enter, with a one-tap copy button. That is the one
   * payment flow that genuinely works from a static website with no server.
   *
   * >>> IMPORTANT: set your real personal/merchant bKash & Nagad number
   *     below before going live. <<<
   * ========================================================================= */
  var EduPayment = {
    NUMBER: "01700-000000",       // TODO: replace with your real bKash / Nagad number
    NUMBER_RAW: "01700000000",    // same number, digits only (used for copy + tel links)
    AMOUNT: 100,

    _injectStyles: function () {
      if (document.getElementById("edu-payment-styles")) return;
      var style = document.createElement("style");
      style.id = "edu-payment-styles";
      style.textContent =
        "#edu-pay-overlay{position:fixed;inset:0;background:rgba(15,15,20,.6);z-index:9998;display:flex;align-items:center;justify-content:center;padding:20px;opacity:0;pointer-events:none;transition:opacity .3s ease;}" +
        "#edu-pay-overlay.active{opacity:1;pointer-events:auto;}" +
        "#edu-pay-modal{background:#fff;width:100%;max-width:440px;border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.35);transform:translateY(16px) scale(.97);opacity:0;transition:transform .35s cubic-bezier(.16,1,.3,1),opacity .35s ease;max-height:90vh;overflow-y:auto;}" +
        "#edu-pay-overlay.active #edu-pay-modal{transform:translateY(0) scale(1);opacity:1;}" +
        ".edu-pay-head{padding:22px 24px 16px;border-bottom:1px solid #f1f1f1;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}" +
        ".edu-pay-title{font-family:'Cormorant Garamond',Georgia,serif;font-size:22px;font-weight:700;color:#1b3168;margin:0 0 4px;}" +
        ".edu-pay-sub{font-size:13px;color:#6b7280;margin:0;}" +
        ".edu-pay-close{background:#f3f4f6;border:none;width:32px;height:32px;border-radius:999px;cursor:pointer;color:#6b7280;flex-shrink:0;font-size:16px;line-height:1;}" +
        ".edu-pay-close:hover{background:#e5e7eb;color:#111827;}" +
        ".edu-pay-body{padding:20px 24px 24px;}" +
        ".edu-pay-amount{text-align:center;background:linear-gradient(135deg,#1b3168,#00a2e8);color:#fff;border-radius:16px;padding:18px;margin-bottom:18px;}" +
        ".edu-pay-amount .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.12em;opacity:.85;font-weight:700;}" +
        ".edu-pay-amount .amt{font-family:'Cormorant Garamond',Georgia,serif;font-size:38px;font-weight:700;line-height:1.2;}" +
        ".edu-pay-methods{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;}" +
        ".edu-pay-method{border:2px solid #eef0f4;border-radius:14px;padding:14px 10px;text-align:center;cursor:pointer;background:#fff;transition:border-color .2s ease,background .2s ease;font-weight:700;font-size:14px;}" +
        ".edu-pay-method.bkash{color:#e2136e;}" +
        ".edu-pay-method.nagad{color:#f6921e;}" +
        ".edu-pay-method:hover, .edu-pay-method.active{border-color:currentColor;background:#fafafa;}" +
        ".edu-pay-steps{background:#f8fafc;border:1px solid #eef0f4;border-radius:14px;padding:14px 16px;font-size:13px;color:#374151;line-height:1.9;margin-bottom:16px;}" +
        ".edu-pay-steps b{color:#111827;}" +
        ".edu-pay-number-row{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;margin:8px 0;}" +
        ".edu-pay-number-row span{font-weight:700;font-family:monospace;font-size:15px;color:#111827;letter-spacing:.03em;}" +
        ".edu-pay-copy{margin-left:auto;background:#1b3168;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-size:11.5px;font-weight:700;cursor:pointer;}" +
        ".edu-pay-copy:hover{background:#00a2e8;}" +
        ".edu-pay-dial{display:block;text-align:center;background:#1b3168;color:#fff;text-decoration:none;padding:13px;border-radius:12px;font-weight:700;font-size:14.5px;margin-bottom:10px;}" +
        ".edu-pay-dial:hover{background:#152654;}" +
        ".edu-pay-confirm{display:block;width:100%;text-align:center;background:#16a34a;color:#fff;border:none;padding:13px;border-radius:12px;font-weight:700;font-size:14.5px;cursor:pointer;}" +
        ".edu-pay-confirm:hover{background:#15803d;}" +
        ".edu-pay-note{font-size:11.5px;color:#9ca3af;text-align:center;margin-top:10px;}";
      document.head.appendChild(style);
    },

    open: function (opts) {
      opts = opts || {};
      var self = this;
      this._injectStyles();

      var existing = document.getElementById("edu-pay-overlay");
      if (existing) existing.remove();

      var overlay = document.createElement("div");
      overlay.id = "edu-pay-overlay";
      var amount = opts.amount || this.AMOUNT;
      var title = opts.title || "Unlock with bKash / Nagad";
      var subtitle = opts.subtitle || "One-time payment, unlocked instantly on this device.";

      overlay.innerHTML =
        '<div id="edu-pay-modal">' +
          '<div class="edu-pay-head">' +
            '<div><p class="edu-pay-title">' + title + '</p><p class="edu-pay-sub">' + subtitle + '</p></div>' +
            '<button type="button" class="edu-pay-close" aria-label="Close">&times;</button>' +
          '</div>' +
          '<div class="edu-pay-body">' +
            '<div class="edu-pay-amount"><div class="lbl">Amount to pay</div><div class="amt">\u09F3' + amount + '</div></div>' +
            '<div class="edu-pay-methods">' +
              '<div class="edu-pay-method bkash active" data-method="bkash"><i class="fa-solid fa-mobile-screen-button"></i> bKash</div>' +
              '<div class="edu-pay-method nagad" data-method="nagad"><i class="fa-solid fa-mobile-screen-button"></i> Nagad</div>' +
            '</div>' +
            '<div class="edu-pay-steps">' +
              '1. Tap <b>"Dial to Send Money"</b> below (opens your phone\u2019s dialer)<br>' +
              '2. On the menu, choose <b>Send Money</b><br>' +
              '3. Enter this number:' +
              '<div class="edu-pay-number-row"><span id="edu-pay-number">' + self.NUMBER + '</span><button type="button" class="edu-pay-copy" id="edu-pay-copy-btn">Copy</button></div>' +
              '4. Enter amount <b>\u09F3' + amount + '</b>, then confirm with your <b>PIN</b>.' +
            '</div>' +
            '<a href="tel:*247%23" id="edu-pay-dial" class="edu-pay-dial"><i class="fa-solid fa-phone"></i> Dial to Send Money (bKash *247#)</a>' +
            '<button type="button" class="edu-pay-confirm" id="edu-pay-confirm-btn">\u2705 I\u2019ve Sent the Payment \u2014 Unlock Now</button>' +
            '<p class="edu-pay-note">Payments are verified manually by our team; unlocking here marks it as paid on this device.</p>' +
          '</div>' +
        '</div>';

      document.body.appendChild(overlay);
      requestAnimationFrame(function () { overlay.classList.add("active"); });
      document.body.style.overflow = "hidden";

      function close() {
        overlay.classList.remove("active");
        document.body.style.overflow = "";
        setTimeout(function () { overlay.remove(); }, 300);
      }

      overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
      overlay.querySelector(".edu-pay-close").addEventListener("click", close);

      var dialLink = overlay.querySelector("#edu-pay-dial");
      var methods = overlay.querySelectorAll(".edu-pay-method");
      methods.forEach(function (m) {
        m.addEventListener("click", function () {
          methods.forEach(function (x) { x.classList.remove("active"); });
          m.classList.add("active");
          if (m.dataset.method === "nagad") {
            dialLink.setAttribute("href", "tel:*167%23");
            dialLink.innerHTML = '<i class="fa-solid fa-phone"></i> Dial to Send Money (Nagad *167#)';
          } else {
            dialLink.setAttribute("href", "tel:*247%23");
            dialLink.innerHTML = '<i class="fa-solid fa-phone"></i> Dial to Send Money (bKash *247#)';
          }
        });
      });

      overlay.querySelector("#edu-pay-copy-btn").addEventListener("click", function () {
        var btn = this;
        var text = self.NUMBER_RAW;
        var done = function () { btn.textContent = "Copied!"; setTimeout(function () { btn.textContent = "Copy"; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(done);
        } else { done(); }
      });

      overlay.querySelector("#edu-pay-confirm-btn").addEventListener("click", function () {
        close();
        if (typeof opts.onConfirm === "function") opts.onConfirm();
      });
    }
  };

  window.EduPayment = EduPayment;
})(window);
