
import { auth, db, storage } from "./firebase.js";

import {
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  onAuthStateChanged,
  signOut
} from "firebase/auth";

import {
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  updateDoc
} from "firebase/firestore";

import {
  ref,
  uploadBytes,
  getDownloadURL
} from "firebase/storage";

const $ = id => document.getElementById(id);

const authView = $("authView");
const dashboardView = $("dashboardView");
const notice = $("authNotice");

let currentUser = null;
let currentProfile = null;
let activePage = "overview";
let cachedTracks = [];

// -------------------------------
// UTILITIES
// -------------------------------

function showNotice(message, type = "info") {
  notice.textContent = message;
  notice.className = `notice ${type}`;
}

function safeText(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function initials(name = "Artist") {
  return name.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(x => x[0]?.toUpperCase() || "")
    .join("") || "A";
}

// -------------------------------
// EMAIL LINK AUTHENTICATION
// -------------------------------

$("authForm").addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("email").value.trim().toLowerCase();
  const role = $("role").value;

  if (!email) {
    showNotice("Enter a valid email address.", "error");
    return;
  }

  const button = $("authButton");

  button.disabled = true;
  button.textContent = "Sending...";

  try {
    const settings = {
      url: window.location.origin,
      handleCodeInApp: true
    };

    await sendSignInLinkToEmail(
      auth,
      email,
      settings
    );

    localStorage.setItem(
      "crimsonWavEmailForSignIn",
      email
    );

    showNotice(
      "Sign-in link sent. Open the email and click the link on this device.",
      "success"
    );

  } catch (error) {
    console.error("Email authentication error:", error);

    showNotice(
      error.message || "Unable to send sign-in link.",
      "error"
    );

  } finally {
    button.disabled = false;
    button.innerHTML = 'Send sign-in link <span>↗</span>';
  }
});

// -------------------------------
// COMPLETE EMAIL SIGN IN
// -------------------------------

async function completeEmailLinkSignIn() {

  if (!isSignInWithEmailLink(auth, window.location.href)) {
    return;
  }

  let email = localStorage.getItem(
    "crimsonWavEmailForSignIn"
  );

  if (!email) {
    email = window.prompt(
      "Enter the email address used to request this sign-in link:"
    );
  }

  if (!email) {
    showNotice("Email address is required.", "error");
    return;
  }

  try {

    const result = await signInWithEmailLink(
      auth,
      email.trim().toLowerCase(),
      window.location.href
    );

    localStorage.removeItem(
      "crimsonWavEmailForSignIn"
    );

    window.history.replaceState(
      {},
      document.title,
      window.location.pathname
    );

    await loadUserProfile(result.user);

  } catch (error) {

    console.error("Email link completion failed:", error);

    showNotice(
      error.message || "Sign-in failed. Request a new link.",
      "error"
    );
  }
}

// -------------------------------
// FIRESTORE USER PROFILE
// -------------------------------

async function loadUserProfile(user) {

  const userRef = doc(db, "users", user.uid);

  let profileSnap = await getDoc(userRef);

  if (!profileSnap.exists()) {

    await setDoc(userRef, {
      uid: user.uid,
      email: user.email,
      displayName:
        user.displayName ||
        user.email.split("@")[0],
      role: "artist",
      photoURL: "",
      createdAt: serverTimestamp()
    });

    profileSnap = await getDoc(userRef);
  }

  const profile = profileSnap.data();

  // Only the existing Firestore profile controls the role.
  if (!["artist", "manager"].includes(profile.role)) {
    throw new Error("Invalid account role.");
  }

  currentUser = user;
  currentProfile = profile;

  renderShell();
  await navigate("overview");
}

// -------------------------------
// AUTH STATE LISTENER
// -------------------------------

onAuthStateChanged(auth, async user => {

  if (!user) {

    currentUser = null;
    currentProfile = null;

    authView.classList.remove("hidden");
    dashboardView.classList.add("hidden");

    return;
  }

  try {

    await loadUserProfile(user);

  } catch (error) {

    console.error("Profile loading error:", error);

    showNotice(
      error.message || "Unable to load your account.",
      "error"
    );

    await signOut(auth);
  }
});

$("logoutButton").addEventListener("click", () => {
  signOut(auth);
});

// -------------------------------
// DASHBOARD SHELL
// -------------------------------

function renderShell() {

  authView.classList.add("hidden");
  dashboardView.classList.remove("hidden");

  $("sideName").textContent =
    currentProfile.displayName || "User";

  $("sideRole").textContent =
    currentProfile.role === "manager"
      ? "Label manager"
      : "Artist account";

  $("sideAvatar").textContent =
    initials(currentProfile.displayName || currentUser.email);

  $("topEmail").textContent = currentUser.email;

  const links = currentProfile.role === "manager"
    ? [
        ["overview", "Overview", "⌂"],
        ["artists", "Artists", "♙"],
        ["submissions", "Song requests", "♫"],
        ["reports", "Reports", "▥"],
        ["profile", "Profile", "◎"]
      ]
    : [
        ["overview", "Overview", "⌂"],
        ["upload", "Upload music", "＋"],
        ["my-music", "My music", "♫"],
        ["royalties", "Royalties", "₹"],
        ["analytics", "Analytics", "▥"],
        ["profile", "Profile", "◎"]
      ];

  $("sideNav").innerHTML = links.map(
    ([id, label, icon]) => `
      <button class="nav-link ${activePage === id ? "active" : ""}"
        data-page="${id}">
        <span>${icon}</span>${label}
      </button>
    `
  ).join("");

  $("sideNav").querySelectorAll("button").forEach(button => {
    button.addEventListener("click", () => {
      navigate(button.dataset.page);
    });
  });
}

// -------------------------------
// TRACK DATABASE
// -------------------------------

async function getTracks() {

  const tracksRef = collection(db, "tracks");

  const q = currentProfile.role === "manager"
    ? query(tracksRef, orderBy("createdAt", "desc"))
    : query(
        tracksRef,
        where("artistId", "==", currentUser.uid)
      );

  const snap = await getDocs(q);

  cachedTracks = snap.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  cachedTracks.sort(
    (a, b) =>
      (b.createdAt?.seconds || 0) -
      (a.createdAt?.seconds || 0)
  );

  return cachedTracks;
}

// -------------------------------
// PAGE NAVIGATION
// -------------------------------

function setPageHeader(title, eyebrow = "YOUR WORKSPACE") {
  $("pageTitle").textContent = title;
  $("pageEyebrow").textContent = eyebrow;
}

async function navigate(page) {

  activePage = page;
  renderShell();

  const titles = {
    overview: "Overview",
    upload: "Upload music",
    "my-music": "My music",
    royalties: "Royalties",
    analytics: "Analytics",
    artists: "Artists",
    submissions: "Song requests",
    reports: "Reports",
    profile: "Profile"
  };

  setPageHeader(titles[page] || "Overview");

  const content = $("pageContent");

  content.innerHTML =
    `<div class="loading">Loading your workspace...</div>`;

  try {

    if (page === "overview") await renderOverview(content);
    else if (page === "upload") renderUpload(content);
    else if (page === "my-music") await renderMyMusic(content);
    else if (page === "royalties") await renderRoyalties(content);
    else if (page === "analytics") await renderAnalytics(content);
    else if (page === "artists") await renderArtists(content);
    else if (page === "submissions") await renderSubmissions(content);
    else if (page === "reports") await renderReports(content);
    else if (page === "profile") renderProfile(content);

  } catch (error) {

    console.error(error);

    content.innerHTML = `
      <div class="notice error">
        ${safeText(error.message || "Something went wrong.")}
      </div>
    `;
  }
}

// -------------------------------
// COMPONENTS
// -------------------------------

function statCard(label, value, detail, symbol) {

  return `
    <article class="stat-card">
      <div class="stat-top">
        <span>${label}</span>
        <b>${symbol}</b>
      </div>
      <strong>${value}</strong>
      <small>${detail}</small>
    </article>
  `;
}

function trackRow(track, manager = false) {

  const status = track.status || "pending";

  return `
    <div class="track-row">

      <div class="track-art">
        ${
          track.coverUrl
            ? `<img src="${safeText(track.coverUrl)}" alt="">`
            : "♫"
        }
      </div>

      <div class="track-info">
        <strong>${safeText(track.title)}</strong>
        <small>
          ${safeText(track.artistName || "Artist")}
          · ${safeText(track.releaseDate || "Release date not set")}
        </small>
      </div>

      <span class="pill ${status}">${status}</span>

      ${
        track.audioUrl
          ? `<audio controls preload="none"
              src="${safeText(track.audioUrl)}"></audio>`
          : ""
      }

      ${
        manager && status === "pending"
          ? `
            <div class="row-actions">
              <button class="mini approve"
                data-approve="${track.id}">Approve</button>

              <button class="mini reject"
                data-reject="${track.id}">Reject</button>
            </div>
          `
          : ""
      }

    </div>
  `;
}

function wireReviewButtons(container) {

  container.querySelectorAll("[data-approve]").forEach(button => {
    button.addEventListener("click", () => {
      reviewTrack(button.dataset.approve, "approved");
    });
  });

  container.querySelectorAll("[data-reject]").forEach(button => {
    button.addEventListener("click", () => {
      reviewTrack(button.dataset.reject, "rejected");
    });
  });
}

async function reviewTrack(id, status) {

  await updateDoc(doc(db, "tracks", id), {
    status,
    reviewedAt: serverTimestamp(),
    reviewedBy: currentUser.uid
  });

  await navigate(activePage);
}

// -------------------------------
// OVERVIEW
// -------------------------------

async function renderOverview(el) {

  const tracks = await getTracks();

  const pending = tracks.filter(
    t => t.status === "pending"
  ).length;

  if (currentProfile.role === "manager") {

    const usersSnap = await getDocs(
      query(
        collection(db, "users"),
        where("role", "==", "artist")
      )
    );

    el.innerHTML = `
      <div class="welcome-banner">
        <div>
          <p class="eyebrow">LABEL CONTROL ROOM</p>
          <h3>Good to have you back.</h3>
          <p>Review submissions and keep releases moving.</p>
        </div>
        <div class="banner-note">
          ♪ <span>THE NEXT RELEASE<br>STARTS HERE</span>
        </div>
      </div>

      <div class="stats-grid">
        ${statCard("Artists", usersSnap.size,
          "Registered artist accounts", "♙")}

        ${statCard("Submissions", tracks.length,
          "Total tracks submitted", "♫")}

        ${statCard("Awaiting review", pending,
          "Needs your attention", "◷")}
      </div>

      <section class="section">
        <div class="section-head">
          <div>
            <p class="eyebrow">LATEST ACTIVITY</p>
            <h3>Recent submissions</h3>
          </div>
          <button class="text-button" id="allSubmissions">
            View all ↗
          </button>
        </div>

        <div class="track-list">
          ${
            tracks.slice(0, 5).map(t => trackRow(t, true)).join("")
            || `<div class="empty">No submissions yet.</div>`
          }
        </div>
      </section>
    `;

    $("allSubmissions").addEventListener("click", () => {
      navigate("submissions");
    });

    wireReviewButtons(el);

  } else {

    const approved = tracks.filter(
      t => t.status === "approved"
    ).length;

    el.innerHTML = `
      <div class="welcome-banner artist-banner">
        <div>
          <p class="eyebrow">ARTIST WORKSPACE</p>
          <h3>Make something that stays.</h3>
          <p>Your music, releases and label updates in one place.</p>
          <button class="light-button" id="startUpload">
            Upload a track ↗
          </button>
        </div>
        <div class="banner-note">
          ♫ <span>CREATE<br>WITHOUT LIMITS</span>
        </div>
      </div>

      <div class="stats-grid">
        ${statCard("Your tracks", tracks.length,
          "Total uploaded", "♫")}

        ${statCard("Approved", approved,
          "Ready for release", "✓")}

        ${statCard("In review", pending,
          "Awaiting manager", "◷")}
      </div>

      <section class="section">
        <div class="section-head">
          <div>
            <p class="eyebrow">YOUR CATALOGUE</p>
            <h3>Recently uploaded</h3>
          </div>
          <button class="text-button" id="viewMusic">
            View all ↗
          </button>
        </div>

        <div class="track-list">
          ${
            tracks.slice(0, 5).map(t => trackRow(t)).join("")
            || `<div class="empty">
              Your catalogue is waiting. Upload your first track.
            </div>`
          }
        </div>
      </section>
    `;

    $("startUpload").addEventListener("click", () => navigate("upload"));
    $("viewMusic").addEventListener("click", () => navigate("my-music"));
  }
}

// -------------------------------
// MUSIC UPLOAD
// -------------------------------

function renderUpload(el) {

  el.innerHTML = `
    <div class="form-layout">

      <section class="panel">

        <p class="eyebrow">NEW SUBMISSION</p>
        <h3>Put your music forward.</h3>
        <p class="muted">
          Upload your audio, artwork and lyrics for label review.
        </p>

        <form id="uploadForm" class="stack-form">

          <label>
            Track title
            <input name="title" required maxlength="100"
              placeholder="Name your track">
          </label>

          <div class="two-col">
            <label>
              Release date
              <input name="releaseDate" type="date">
            </label>

            <label>
              Genre
              <input name="genre" placeholder="Indie pop, R&B...">
            </label>
          </div>

          <label>
            Lyrics
            <textarea name="lyrics" rows="6"
              placeholder="Paste your lyrics here..."></textarea>
          </label>

          <label>
            Audio file (MP3, WAV, FLAC)
            <input name="audio" type="file"
              accept="audio/*" required>
          </label>

          <label>
            Cover artwork (JPG or PNG)
            <input name="cover" type="file"
              accept="image/png,image/jpeg,image/webp">
          </label>

          <button class="primary" type="submit" id="uploadButton">
            Submit for approval ↗
          </button>

          <div class="notice" id="uploadNotice"></div>

        </form>
      </section>

      <aside class="upload-aside">
        <div class="aside-icon">♫</div>
        <h4>Before you submit</h4>
        <ul>
          <li>Upload audio you own or can distribute.</li>
          <li>Use artwork you have permission to use.</li>
          <li>Check spelling and release date.</li>
          <li>Your manager must approve the track.</li>
        </ul>
      </aside>

    </div>
  `;

  $("uploadForm").addEventListener("submit", uploadTrack);
}

async function uploadTrack(event) {

  event.preventDefault();

  const form = event.currentTarget;
  const data = new FormData(form);

  const audio = data.get("audio");
  const cover = data.get("cover");

  const msg = $("uploadNotice");
  const button = $("uploadButton");

  if (!audio || !audio.name) {
    msg.textContent = "Choose an audio file.";
    msg.className = "notice error";
    return;
  }

  button.disabled = true;
  button.textContent = "Uploading...";

  try {

    const safeName = audio.name.replace(
      /[^a-zA-Z0-9._-]/g, "_"
    );

    const audioRef = ref(
      storage,
      `tracks/${currentUser.uid}/${Date.now()}-${safeName}`
    );

    await uploadBytes(audioRef, audio, {
      contentType: audio.type || "audio/mpeg"
    });

    const audioUrl = await getDownloadURL(audioRef);

    let coverUrl = "";

    if (cover && cover.name) {

      const coverRef = ref(
        storage,
        `covers/${currentUser.uid}/${Date.now()}-${cover.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`
      );

      await uploadBytes(coverRef, cover);

      coverUrl = await getDownloadURL(coverRef);
    }

    await addDoc(collection(db, "tracks"), {

      title: String(data.get("title")).trim(),
      releaseDate: String(data.get("releaseDate") || ""),
      genre: String(data.get("genre") || ""),
      lyrics: String(data.get("lyrics") || ""),

      audioUrl,
      coverUrl,
      audioName: audio.name,

      artistId: currentUser.uid,
      artistName:
        currentProfile.displayName ||
        currentUser.email.split("@")[0],

      status: "pending",
      createdAt: serverTimestamp()
    });

    msg.textContent =
      "Track submitted. Your manager can now review it.";

    msg.className = "notice success";

    form.reset();

  } catch (error) {

    console.error(error);

    msg.textContent =
      error.message || "Upload failed. Check Storage rules.";

    msg.className = "notice error";

  } finally {

    button.disabled = false;
    button.textContent = "Submit for approval ↗";
  }
}

// -------------------------------
// MY MUSIC
// -------------------------------

async function renderMyMusic(el) {

  const tracks = await getTracks();

  el.innerHTML = `
    <div class="section-head">
      <div>
        <p class="eyebrow">YOUR CATALOGUE</p>
        <h3>All uploaded tracks</h3>
      </div>
      <button class="primary" id="newTrack">
        ＋ Upload track
      </button>
    </div>

    <div class="track-list">
      ${
        tracks.map(t => trackRow(t)).join("")
        || `<div class="empty">No tracks uploaded yet.</div>`
      }
    </div>
  `;

  $("newTrack").addEventListener("click", () => navigate("upload"));
}

// -------------------------------
// MANAGER SUBMISSIONS
// -------------------------------

async function renderSubmissions(el) {

  const tracks = await getTracks();

  el.innerHTML = `
    <div class="section-head">
      <div>
        <p class="eyebrow">LABEL INBOX</p>
        <h3>Track submissions</h3>
      </div>
      <span class="pill pending">
        ${tracks.filter(t => t.status === "pending").length} pending
      </span>
    </div>

    <div class="filter-row">
      Review tracks submitted by your artists.
    </div>

    <div class="track-list">
      ${
        tracks.map(t => trackRow(t, true)).join("")
        || `<div class="empty">No artist submissions yet.</div>`
      }
    </div>
  `;

  wireReviewButtons(el);
}

// -------------------------------
// ARTISTS
// -------------------------------

async function renderArtists(el) {

  const snap = await getDocs(
    query(
      collection(db, "users"),
      where("role", "==", "artist")
    )
  );

  const artists = snap.docs.map(d => d.data());

  el.innerHTML = `
    <p class="eyebrow">LABEL ROSTER</p>
    <h3 class="page-subtitle">Artist profiles</h3>

    <div class="artist-grid">
      ${
        artists.map(a => `
          <article class="artist-card">
            <div class="artist-avatar">
              ${initials(a.displayName || a.email)}
            </div>
            <h4>${safeText(a.displayName || "Artist")}</h4>
            <p>${safeText(a.email)}</p>
            <span class="pill approved">Artist</span>
          </article>
        `).join("")
        || `<div class="empty">No artist accounts yet.</div>`
      }
    </div>
  `;
}

// -------------------------------
// ROYALTIES
// -------------------------------

async function renderRoyalties(el) {

  const tracks = await getTracks();

  el.innerHTML = `
    <div class="notice info">
      Royalty figures are placeholders until verified streaming
      or accounting data is connected.
    </div>

    <div class="stats-grid">
      ${statCard("Recorded revenue", "₹0.00",
        "No earnings entered yet", "₹")}

      ${statCard("Royalty rate", "Not set",
        "Configure per contract", "%")}

      ${statCard("Approved tracks",
        tracks.filter(t => t.status === "approved").length,
        "Approved by label", "✓")}
    </div>

    <section class="panel">
      <h3>Royalty records</h3>
      <p class="muted">
        Add verified statements and contract rates before
        calculating payouts.
      </p>
    </section>
  `;
}

// -------------------------------
// ANALYTICS
// -------------------------------

async function renderAnalytics(el) {

  const tracks = await getTracks();

  const approved = tracks.filter(
    t => t.status === "approved"
  ).length;

  const pending = tracks.filter(
    t => t.status === "pending"
  ).length;

  const rejected = tracks.filter(
    t => t.status === "rejected"
  ).length;

  el.innerHTML = `
    <p class="eyebrow">CATALOGUE PERFORMANCE</p>
    <h3 class="page-subtitle">Analytics overview</h3>

    <div class="stats-grid">
      ${statCard("Total tracks", tracks.length,
        "Uploaded catalogue", "♫")}

      ${statCard("Approved", approved,
        "Approval rate: " +
        (tracks.length ? Math.round(approved / tracks.length * 100) : 0)
        + "%", "✓")}

      ${statCard("Pending", pending,
        "Under review", "◷")}
    </div>

    <section class="panel">
      <h3>Track status</h3>

      <div class="bar-chart">

        <div>
          <span>Approved</span>
          <b style="width:${tracks.length ? approved / tracks.length * 100 : 0}%"></b>
        </div>

        <div>
          <span>Pending</span>
          <b style="width:${tracks.length ? pending / tracks.length * 100 : 0}%"></b>
        </div>

        <div>
          <span>Rejected</span>
          <b style="width:${tracks.length ? rejected / tracks.length * 100 : 0}%"></b>
        </div>

      </div>
    </section>
  `;
}

// -------------------------------
// REPORTS
// -------------------------------

async function renderReports(el) {

  const tracks = await getTracks();

  el.innerHTML = `
    <p class="eyebrow">LABEL SUMMARY</p>
    <h3 class="page-subtitle">Reports</h3>

    <div class="stats-grid">
      ${statCard("Total submissions", tracks.length,
        "All statuses", "♫")}

      ${statCard("Approved",
        tracks.filter(t => t.status === "approved").length,
        "Approved tracks", "✓")}

      ${statCard("Rejected",
        tracks.filter(t => t.status === "rejected").length,
        "Rejected tracks", "×")}
    </div>

    <section class="panel">
      <h3>Submission register</h3>

      <div class="track-list">
        ${
          tracks.map(t => trackRow(t)).join("")
          || `<div class="empty">No data to report yet.</div>`
        }
      </div>
    </section>
  `;
}

// -------------------------------
// PROFILE
// -------------------------------

function renderProfile(el) {

  el.innerHTML = `
    <div class="profile-layout">

      <section class="panel profile-panel">

        <div class="profile-avatar">
          ${initials(currentProfile.displayName || currentUser.email)}
        </div>

        <p class="eyebrow">ACCOUNT DETAILS</p>

        <h3>
          ${safeText(currentProfile.displayName || "Your profile")}
        </h3>

        <p class="muted">
          ${safeText(currentUser.email)}
        </p>

        <span class="pill approved">
          ${safeText(currentProfile.role)}
        </span>

        <form id="profileForm" class="stack-form">

          <label>
            Display name
            <input name="displayName"
              maxlength="60"
              value="${safeText(currentProfile.displayName || "")}"
              required>
          </label>

          <button class="primary">Save profile</button>

          <div class="notice" id="profileNotice"></div>

        </form>

      </section>
    </div>
  `;

  $("profileForm").addEventListener("submit", async event => {

    event.preventDefault();

    const name = new FormData(event.currentTarget)
      .get("displayName").trim();

    try {

      await updateDoc(
        doc(db, "users", currentUser.uid),
        { displayName: name }
      );

      currentProfile.displayName = name;

      renderShell();

      $("profileNotice").textContent = "Profile updated.";
      $("profileNotice").className = "notice success";

    } catch (error) {

      $("profileNotice").textContent = error.message;
      $("profileNotice").className = "notice error";
    }
  });
}

// -------------------------------
// START APPLICATION
// -------------------------------

completeEmailLinkSignIn();

