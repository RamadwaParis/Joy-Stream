/* ---------- Storage helpers (Postgres-backed shim) ---------- */
// This shim preserves the DB.get / DB.set synchronous API expected by the UI,
// while persisting data to Postgres via the backend API. It keeps an in-memory
// snapshot (__MEM) and exposes a DB._init() promise to bootstrap data from the server.
const __MEM = {
  alumni: [],
  templates: [
    "Wishing you a wonderful birthday filled with joy and success!",
    "Happy Birthday! May your day be as bright as your smile.",
    "Happy Birthday. Wishing you continued success and good health.",
    "Another year wiser – or at least better at pretending! Happy Birthday!"
  ],
  messages: {}
};

const DB = {
  get(k){
    if (k in __MEM) return JSON.parse(JSON.stringify(__MEM[k]));
    return null;
  },
  set(k, v){
    __MEM[k] = JSON.parse(JSON.stringify(v));
    // Trigger async syncs for alumni updates
    if (k === 'alumni') {
      // Fire-and-forget: sync differences with server
      syncAlumniWithServer(__MEM.alumni).catch(err => console.error('alumni sync error', err));
    }
    // templates/messages remain only in memory for now
  },
  // initialize from server
  async _init(){
    try{
      const res = await fetch('/test-db');
      if (!res.ok) throw new Error('Failed to fetch alumni from server');
      const json = await res.json();
      // Normalize server data to a consistent shape used by the UI
      const raw = Array.isArray(json.data) ? json.data : (json.data || []);
      __MEM.alumni = raw.map(a => ({
        id: a.id,
        fullname: a.fullname || a.name || '',
        email: a.email || '',
        username: a.username || '',
        password: a.password || '',
        dob: a.dob || a.date_of_birth || '',
        approved: !!a.approved,
        // support both snake_case (profile_pic) and camelCase (profilePic)
        profilePic: a.profilePic || a.profile_pic || `https://ui-avatars.com/api/?name=${encodeURIComponent(a.fullname || a.email || 'User')}&size=160`,
        created_at: a.created_at
      }));
    }catch(err){
      console.warn('DB._init: could not load alumni from server, using empty list', err && err.message);
      __MEM.alumni = __MEM.alumni || [];
    }
  }
};

function findByEmail(list, email){ return (list || []).find(x => x.email === email); }

// Sync helper: create missing users and apply server-side approval/decline
async function syncAlumniWithServer(localList){
  // fetch current server state
  const srvRes = await fetch('/test-db');
  if (!srvRes.ok) throw new Error('failed to fetch server alumni');
  const srvJson = await srvRes.json();
  const serverList = Array.isArray(srvJson.data) ? srvJson.data : [];

  const srvByEmail = {}; serverList.forEach(s => srvByEmail[s.email] = s);

  // 1) Create new users present locally but not on server
  for (const local of localList){
    if (!local.email) continue;
    if (!srvByEmail[local.email]){
      try{
        await fetch('/api/users/signup', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullname: local.fullname, email: local.email, username: local.username, password: local.password, dob: local.dob })
        });
      }catch(err){ console.error('Error creating user on server', local.email, err); }
    }
  }

  // 2) Apply approval/decline changes: compare local to server and call admin endpoints
  const afterRes = await fetch('/test-db');
  const afterJson = await afterRes.json();
  const afterList = Array.isArray(afterJson.data) ? afterJson.data : [];
  const afterByEmail = {}; afterList.forEach(s => afterByEmail[s.email] = s);

  for (const local of localList){
    const srv = afterByEmail[local.email];
    if (!srv) continue;
    const localApproved = !!local.approved;
    const srvApproved = !!srv.approved;
    if (localApproved && !srvApproved){
      // approve on server
      try{ await fetch(`/api/admin/approve/${srv.id}`, { method: 'POST' }); } catch(e){ console.error('approve failed', e); }
    } else if (!localApproved && srvApproved){
      // decline on server (delete)
      try{ await fetch(`/api/admin/decline/${srv.id}`, { method: 'DELETE' }); } catch(e){ console.error('decline failed', e); }
    }
  }

  // refresh local memory
  const finalRes = await fetch('/test-db');
  const finalJson = await finalRes.json();
  __MEM.alumni = Array.isArray(finalJson.data) ? finalJson.data : [];
}

// Periodic polling to refresh alumni from server and update UI if changed
async function fetchAndApplyServerAlumni(){
  try{
    const res = await fetch('/test-db');
    if (!res.ok) return;
    const json = await res.json();
    const serverList = Array.isArray(json.data) ? json.data : [];
    const oldJson = JSON.stringify(__MEM.alumni || []);
    const newJson = JSON.stringify(serverList);
    if (oldJson !== newJson){
      __MEM.alumni = serverList;
      // refresh UI if loaded
      try{
        if (document.getElementById('adminDash')?.style.display !== 'none' && typeof loadAdminDash === 'function') loadAdminDash();
        if (document.getElementById('alumniDash')?.style.display !== 'none'){
          if (typeof loadDashboard === 'function') loadDashboard();
          if (typeof loadUsersTab === 'function') loadUsersTab();
          if (typeof loadMessagesTab === 'function') loadMessagesTab();
          if (typeof loadProfileTab === 'function') loadProfileTab();
        }
      }catch(e){ console.warn('UI refresh error', e); }
    }
  }catch(e){ /* silent */ }
}

const POLL_INTERVAL_MS = 5000;
let _pollHandle = null;

/* ---------- Utilities ---------- */
function validateEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

function isUsernameUnique(username, excludeEmail = null) {
  const alumni = DB.get('alumni') || [];
  return !alumni.some(a => a.username === username && a.email !== excludeEmail);
}

function generateUsername(fullname) {
  let base = fullname.toLowerCase().replace(/\s+/g, '');
  let username = base;
  let counter = 1;
  while (!isUsernameUnique(username)) {
    username = base + counter;
    counter++;
  }
  return username;
}

function isBirthdayToday(dob) {
  const today = new Date();
  const bday = new Date(dob);
  return today.getMonth() === bday.getMonth() && today.getDate() === bday.getDate();
}

function showBirthdayAnimation(name) {
  // Fireworks
  const fireworksDiv = document.createElement('div');
  fireworksDiv.className = 'fireworks';
  document.body.appendChild(fireworksDiv);
  
  const colors = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff'];
  for (let i = 0; i < 50; i++) {
    setTimeout(() => {
      const fw = document.createElement('div');
      fw.className = 'firework';
      fw.style.left = Math.random() * 100 + '%';
      fw.style.top = Math.random() * 100 + '%';
      fw.style.background = colors[Math.floor(Math.random() * colors.length)];
      fw.style.setProperty('--tx', (Math.random() - 0.5) * 200 + 'px');
      fw.style.setProperty('--ty', (Math.random() - 0.5) * 200 + 'px');
      fireworksDiv.appendChild(fw);
      setTimeout(() => fw.remove(), 1000);
    }, i * 50);
  }

  // Birthday popup
  const popup = document.createElement('div');
  popup.className = 'birthday-popup';
  popup.innerHTML = `
    <h2>🎉 Happy Birthday, ${name}! 🎉</h2>
    <p>Wishing you an amazing day filled with joy!</p>
    <button class="btn" onclick="this.parentElement.remove()">Thank You! 🎈</button>
  `;
  document.body.appendChild(popup);

  setTimeout(() => {
    fireworksDiv.remove();
    if (popup.parentElement) popup.remove();
  }, 5000);
}

/* ---------- Theme toggle ---------- */
const themeToggle = document.getElementById('themeToggle');
themeToggle.addEventListener('click', ()=>{ 
  const cur = document.body.getAttribute('data-theme') || 'light';
  const newTheme = cur === 'light' ? 'dark' : 'light';
  document.body.setAttribute('data-theme', newTheme);
  themeToggle.textContent = newTheme === 'light' ? '🌙 Dark Mode' : '☀️ Light Mode';
});

/* ---------- Tab Navigation ---------- */
function setupTabs(container) {
  const tabs = container.querySelectorAll('.tab-btn');
  const contents = container.querySelectorAll('.tab-content');
  
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      contents.forEach(c => c.style.display = 'none');
      tab.classList.add('active');
      const target = tab.getAttribute('data-tab');
      const targetContent = container.querySelector(`#${target}Tab`);
      if (targetContent) targetContent.style.display = 'block';
    });
  });
}

/* ---------- Auth UI ---------- */
const authCard = document.getElementById('authCard');

function renderAuth(){
  authCard.innerHTML = `
    <div id="loginView">
      <div class="section-title"><h2>Login</h2></div>
      <div class="field"><label>Email or Username</label><input id="loginIdentifier" type="text"></div>
      <div class="field"><label>Password</label><input id="loginPass" type="password"></div>
      <div style="display:flex;gap:8px;margin-bottom:8px">
        <button class="btn" id="loginBtn">Login</button>
        <button class="btn ghost" id="showSignup">Sign up</button>
      </div>
      <button class="btn ghost" id="forgotPassword" style="width:100%;font-size:12px">Forgot Password?</button>
    </div>
    <div id="signupView" style="display:none">
      <div class="section-title"><h2>Sign Up</h2></div>
      <div class="field"><label>Full Name</label><input id="signupName"></div>
      <div class="field"><label>Email</label><input id="signupEmail" type="email"></div>
      <div class="field"><label>Username</label><input id="signupUsername"></div>
      <div class="field"><label>Password</label><input id="signupPass" type="password"></div>
      <div class="field"><label>Date of Birth</label><input id="signupDOB" type="date"></div>
      <div style="display:flex;gap:8px">
        <button class="btn" id="signupBtn">Sign Up</button>
        <button class="btn ghost" id="showLogin">Back</button>
      </div>
    </div>
  `;

  document.getElementById('showSignup').addEventListener('click', ()=>{
    document.getElementById('loginView').style.display='none';
    document.getElementById('signupView').style.display='block';
  });
  
  document.getElementById('showLogin').addEventListener('click', ()=>{
    document.getElementById('signupView').style.display='none';
    document.getElementById('loginView').style.display='block';
  });

  document.getElementById('forgotPassword').addEventListener('click', ()=>{
    document.getElementById('resetPasswordModal').classList.add('active');
  });

  document.getElementById('signupBtn').addEventListener('click', handleSignup);
  document.getElementById('loginBtn').addEventListener('click', handleLogin);
}

function handleSignup() {
  const name = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const username = document.getElementById('signupUsername').value.trim() || generateUsername(name);
  const pass = document.getElementById('signupPass').value;
  const dob = document.getElementById('signupDOB').value;
  
  if(!name || !email || !pass || !dob) {
    alert("Please fill all required fields");
    return;
  }
  
  if (!validateEmail(email)) {
    alert("Please enter a valid email address");
    return;
  }
  
  let alumni = DB.get('alumni') || [];
  
  if (alumni.find(a => a.email === email)) {
    alert("Email already exists");
    return;
  }
  
  if (!isUsernameUnique(username)) {
    alert("Username already exists. Please choose another one.");
    return;
  }

  // Show confirmation modal
  const modal = document.getElementById('confirmDetailsModal');
  const content = document.getElementById('confirmDetailsContent');
  content.innerHTML = `
    <div style="padding:12px;background:rgba(0,0,0,0.02);border-radius:8px;margin:12px 0">
      <p><strong>Name:</strong> ${name}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Username:</strong> ${username}</p>
      <p><strong>Birthday:</strong> ${new Date(dob).toLocaleDateString()}</p>
    </div>
  `;
  modal.classList.add('active');
  
  document.getElementById('confirmYesBtn').onclick = () => {
    alumni.push({
      fullname: name,
      email: email,
      username: username,
      password: pass,
      dob: dob,
      approved: false,
      profilePic: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&size=160`,
      wishes: []
    });
    DB.set('alumni', alumni);
    modal.classList.remove('active');
    alert("Signup successful! Waiting for admin approval.");
    renderAuth();
  };
  
  document.getElementById('confirmNoBtn').onclick = () => {
    modal.classList.remove('active');
  };
}

function handleLogin() {
  const identifier = document.getElementById('loginIdentifier').value.trim();
  const pass = document.getElementById('loginPass').value;
  
  // Admin login
  if ((identifier === 'admin@alumni.com' || identifier === 'admin') && pass === 'admin123') {
    showAdmin();
    return;
  }
  // Try server-side login first (handles hashed passwords)
  (async () => {
    try {
      const resp = await fetch('/api/users/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password: pass })
      });

      if (resp.ok) {
        const data = await resp.json();
        // Server might return { user: { ... } } or the user object directly
        const src = data.user || data;
        const user = {
          id: src.id,
          fullname: src.fullname || src.name || '',
          email: src.email || '',
          username: src.username || '',
          dob: src.dob || src.date_of_birth || '',
          approved: !!src.approved,
          profilePic: src.profilePic || src.profile_pic || `https://ui-avatars.com/api/?name=${encodeURIComponent(src.fullname||src.email||'User')}&size=160`
        };
        showAlumni(user);
        return;
      }
      else {
        // Show server-provided error message (helps surface 'Incorrect password' or 'Not approved')
        try{
          const errJson = await resp.json();
          if (errJson && errJson.message) {
            alert(errJson.message);
            return; // stop; user saw server message
          }
        }catch(e){ /* ignore parse errors */ }
      }
    } catch (err) {
      // network or server error -> fall back to local
      console.warn('Server login failed, falling back to local check', err && err.message);
    }

    // Fallback: local in-memory DB check (keeps offline behavior)
    let alumni = DB.get('alumni') || [];
    const user = alumni.find(a => (a.email === identifier || a.username === identifier) && a.password === pass);
    if (!user) {
      alert("Invalid credentials");
      return;
    }
    if (!user.approved) {
      alert("Waiting for admin approval");
      return;
    }
    showAlumni(user);
  })();
}

/* ---------- Password Reset ---------- */
document.getElementById('resetSubmitBtn').addEventListener('click', () => {
  const identifier = document.getElementById('resetIdentifier').value.trim();
  const alumni = DB.get('alumni') || [];
  const user = alumni.find(a => a.email === identifier || a.username === identifier);
  
  if (user) {
    const newPass = prompt(`New password for ${user.fullname}:`);
    if (newPass) {
      user.password = newPass;
      DB.set('alumni', alumni);
      alert("Password reset successful!");
      document.getElementById('resetPasswordModal').classList.remove('active');
      document.getElementById('resetIdentifier').value = '';
    }
  } else {
    alert("User not found");
  }
});

document.getElementById('resetCancelBtn').addEventListener('click', () => {
  document.getElementById('resetPasswordModal').classList.remove('active');
  document.getElementById('resetIdentifier').value = '';
});

/* ---------- ADMIN DASHBOARD ---------- */
const adminDash = document.getElementById('adminDash');

function showAdmin(){
  authCard.style.display = 'none';
  adminDash.style.display = 'block';
  alumniDash.style.display = 'none';
  setupTabs(adminDash);
  loadAdminDash();
}

document.getElementById('adminLogout').addEventListener('click', ()=>{
  adminDash.style.display = 'none';
  authCard.style.display = 'block';
  renderAuth();
});

function loadAdminDash(){
  const alumni = DB.get('alumni') || [];
  const pending = alumni.filter(a => !a.approved);
  
  // Pending approvals
  const pendingList = document.getElementById('pendingList');
  pendingList.innerHTML = '';
  
  if (pending.length === 0) {
    pendingList.innerHTML = '<p class="small" style="text-align:center;padding:20px">No pending approvals</p>';
  } else {
    pending.forEach(a => {
      const li = document.createElement('div');
      li.className = 'list-item';
      li.innerHTML = `
        <div>
          <strong>${a.fullname}</strong> (${a.username})
          <div class="small">${a.email} • ${new Date(a.dob).toLocaleDateString()}</div>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn approveBtn">Approve</button>
          <button class="btn danger declineBtn">Decline</button>
        </div>
      `;
      
      li.querySelector('.approveBtn').addEventListener('click', async () => {
        const allAlumni = DB.get('alumni') || [];
        const idx = allAlumni.findIndex(al => al.email === a.email);
        if (idx === -1) return;
        const id = allAlumni[idx].id;
        // Try to approve on server first; fall back to local change if network fails
        try {
          const res = await fetch(`/api/admin/approve/${id}`, { method: 'POST' });
          if (!res.ok) throw new Error(`Server responded ${res.status}`);
          allAlumni[idx].approved = true;
          DB.set('alumni', allAlumni);
          alert(`${allAlumni[idx].fullname} has been approved!`);
          loadAdminDash();
        } catch (err) {
          console.warn('Approve request failed, applying locally', err);
          allAlumni[idx].approved = true;
          DB.set('alumni', allAlumni);
          alert(`${allAlumni[idx].fullname} has been approved locally (server sync pending).`);
          loadAdminDash();
        }
      });
      
      li.querySelector('.declineBtn').addEventListener('click', async () => {
        if (!confirm(`Decline ${a.fullname}'s application?`)) return;
        const allAlumni = DB.get('alumni') || [];
        const idx = allAlumni.findIndex(al => al.email === a.email);
        if (idx === -1) return;
        const id = allAlumni[idx].id;
        try {
          const res = await fetch(`/api/admin/decline/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(`Server responded ${res.status}`);
          allAlumni.splice(idx, 1);
          DB.set('alumni', allAlumni);
          alert(`${a.fullname}'s application has been declined`);
          loadAdminDash();
        } catch (err) {
          console.warn('Decline request failed, removing locally', err);
          allAlumni.splice(idx, 1);
          DB.set('alumni', allAlumni);
          alert(`${a.fullname}'s application has been removed locally (server sync pending).`);
          loadAdminDash();
        }
      });
      
      pendingList.appendChild(li);
    });
  }

  // Templates
  const templateList = document.getElementById('templateList');
  templateList.innerHTML = '';
  const templates = DB.get('templates') || [];
  
  templates.forEach((t, i) => {
    const li = document.createElement('div');
    li.className = 'list-item';
    li.innerHTML = `<div>${t}</div><button class="btn danger">Delete</button>`;
    li.querySelector('button').addEventListener('click', () => {
      templates.splice(i, 1);
      DB.set('templates', templates);
      loadAdminDash();
    });
    templateList.appendChild(li);
  });

  // All users
  const allUsersList = document.getElementById('allUsersList');
  allUsersList.innerHTML = '';
  document.getElementById('userCount').textContent = `${alumni.length} users`;
  
  alumni.forEach(a => {
    const userCard = document.createElement('div');
    userCard.className = 'user-card';
    userCard.innerHTML = `
      <img src="${a.profilePic}" class="profile-pic-small" alt="${a.fullname}">
      <div style="flex:1">
        <strong>${a.fullname}</strong> (@${a.username})
        <div class="small">${a.email} • ${new Date(a.dob).toLocaleDateString()}</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <div class="pill">${a.approved ? 'Approved' : 'Pending'}</div>
        <button class="btn danger deleteUserBtn" data-email="${a.email}">Delete</button>
      </div>
    `;
    allUsersList.appendChild(userCard);
  });
  
  // Add delete functionality
  document.querySelectorAll('.deleteUserBtn').forEach(btn => {
    btn.addEventListener('click', () => {
      (async () => {
        const email = btn.getAttribute('data-email');
        const alumni = DB.get('alumni') || [];
        const user = alumni.find(u => u.email === email);
        if (!user) return;
        if (!confirm(`Are you sure you want to delete ${user.fullname}? This action cannot be undone.`)) return;
        const idx = alumni.findIndex(u => u.email === email);
        try {
          const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(`Server responded ${res.status}`);
          if (idx !== -1) alumni.splice(idx, 1);
          DB.set('alumni', alumni);
          alert(`${user.fullname} has been deleted successfully`);
          loadAdminDash();
        } catch (err) {
          console.warn('Delete user failed, removing locally', err);
          if (idx !== -1) alumni.splice(idx, 1);
          DB.set('alumni', alumni);
          alert(`${user.fullname} has been deleted locally (server sync pending).`);
          loadAdminDash();
        }
      })();
    });
  });
}

document.getElementById('addTemplateBtn').addEventListener('click', () => {
  const newTemplate = document.getElementById('newTemplate').value.trim();
  if (newTemplate) {
    const templates = DB.get('templates') || [];
    templates.push(newTemplate);
    DB.set('templates', templates);
    document.getElementById('newTemplate').value = '';
    loadAdminDash();
  }
});

/* ---------- ALUMNI DASHBOARD ---------- */
const alumniDash = document.getElementById('alumniDash');
let alumniUser = null;

function showAlumni(user) {
  authCard.style.display = 'none';
  adminDash.style.display = 'none';
  alumniDash.style.display = 'block';
  alumniUser = user;
  
  setupTabs(alumniDash);
  
  document.getElementById('alumniUserName').textContent = user.fullname;
  
  // Check if it's user's birthday
  if (isBirthdayToday(user.dob)) {
    setTimeout(() => showBirthdayAnimation(user.fullname), 500);
  }
  
  loadDashboard();
  loadUsersTab();
  loadMessagesTab();
  loadProfileTab();
  startBirthdayReminders();
  initializeCalendar();
}

document.getElementById('alumniLogout').addEventListener('click', () => {
  alumniDash.style.display = 'none';
  authCard.style.display = 'block';
  alumniUser = null;
  renderAuth();
});

/* ---------- Calendar ---------- */
let currentCalendarDate = new Date();

function initializeCalendar() {
  renderCalendar();
  
  document.getElementById('prevMonth').addEventListener('click', () => {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() - 1);
    renderCalendar();
  });
  
  document.getElementById('nextMonth').addEventListener('click', () => {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() + 1);
    renderCalendar();
  });
  
  document.getElementById('closeBirthdayModal').addEventListener('click', () => {
    document.getElementById('birthdayModal').classList.remove('active');
  });
}

function renderCalendar() {
  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();
  
  document.getElementById('currentMonthYear').textContent = 
    new Date(year, month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const prevLastDay = new Date(year, month, 0);
  
  const firstDayOfWeek = firstDay.getDay();
  const lastDate = lastDay.getDate();
  const prevLastDate = prevLastDay.getDate();
  
  const alumni = (DB.get('alumni') || []).filter(a => a.approved);
  const birthdayMap = {};
  
  // Map birthdays to dates
  alumni.forEach(a => {
    const bday = new Date(a.dob);
    const key = `${bday.getMonth()}-${bday.getDate()}`;
    if (!birthdayMap[key]) birthdayMap[key] = [];
    birthdayMap[key].push(a);
  });
  
  const calendarDiv = document.getElementById('calendarView');
  calendarDiv.innerHTML = '';
  calendarDiv.className = 'calendar';
  
  // Day headers
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  days.forEach(day => {
    const header = document.createElement('div');
    header.className = 'calendar-header';
    header.textContent = day;
    calendarDiv.appendChild(header);
  });
  
  // Previous month days
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const dayDiv = document.createElement('div');
    dayDiv.className = 'calendar-day other-month';
    dayDiv.textContent = prevLastDate - i;
    calendarDiv.appendChild(dayDiv);
  }
  
  // Current month days
  const today = new Date();
  for (let day = 1; day <= lastDate; day++) {
    const dayDiv = document.createElement('div');
    dayDiv.className = 'calendar-day';
    dayDiv.textContent = day;
    
    const key = `${month}-${day}`;
    const hasBirthday = birthdayMap[key] && birthdayMap[key].length > 0;
    
    if (hasBirthday) {
      dayDiv.classList.add('has-birthday');
      dayDiv.title = `${birthdayMap[key].length} birthday${birthdayMap[key].length > 1 ? 's' : ''}`;
    }
    
    // Mark today
    if (year === today.getFullYear() && month === today.getMonth() && day === today.getDate()) {
      dayDiv.classList.add('today');
    }
    
    // Click handler
    if (hasBirthday) {
      dayDiv.addEventListener('click', () => showBirthdaysForDate(month, day, birthdayMap[key]));
    }
    
    calendarDiv.appendChild(dayDiv);
  }
  
  // Next month days
  const remainingDays = 42 - (firstDayOfWeek + lastDate);
  for (let day = 1; day <= remainingDays; day++) {
    const dayDiv = document.createElement('div');
    dayDiv.className = 'calendar-day other-month';
    dayDiv.textContent = day;
    calendarDiv.appendChild(dayDiv);
  }
}

function showBirthdaysForDate(month, day, users) {
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 
                      'July', 'August', 'September', 'October', 'November', 'December'];
  
  const modal = document.getElementById('birthdayModal');
  const title = document.getElementById('birthdayModalTitle');
  const content = document.getElementById('birthdayModalContent');
  
  title.textContent = `🎂 Birthdays on ${monthNames[month]} ${day}`;
  content.innerHTML = '';
  
  users.forEach(user => {
    const userCard = document.createElement('div');
    userCard.className = 'user-card';
    userCard.style.marginBottom = '8px';
    userCard.innerHTML = `
      <img src="${user.profilePic}" class="profile-pic-small" alt="${user.fullname}">
      <div style="flex:1">
        <strong>${user.fullname}</strong> (@${user.username})
        <div class="small">${new Date(user.dob).toLocaleDateString()}</div>
      </div>
      ${user.email !== alumniUser.email ? `<button class="btn messageUserBtn" data-email="${user.email}">Send Wish</button>` : '<div class="pill">You</div>'}
    `;
    content.appendChild(userCard);
  });
  
  // Add event listeners to message buttons
  content.querySelectorAll('.messageUserBtn').forEach(btn => {
    btn.addEventListener('click', () => {
      const email = btn.getAttribute('data-email');
      modal.classList.remove('active');
      openChatWithUser(email);
      // Switch to messages tab
      alumniDash.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
      alumniDash.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
      alumniDash.querySelector('[data-tab="messages"]').classList.add('active');
      document.getElementById('messagesTab').style.display = 'block';
    });
  });
  
  modal.classList.add('active');
}

document.getElementById('alumniLogout').addEventListener('click', () => {
  alumniDash.style.display = 'none';
  authCard.style.display = 'block';
  alumniUser = null;
  renderAuth();
});

/* ---------- Dashboard Tab ---------- */
function loadDashboard() {
  const alumni = DB.get('alumni') || [];
  const approved = alumni.filter(a => a.approved && a.email !== alumniUser.email);
  
  // Today's birthdays
  const todayDiv = document.getElementById('todayBirthdays');
  const todayBirthdays = approved.filter(a => isBirthdayToday(a.dob));
  
  if (todayBirthdays.length > 0) {
    todayDiv.innerHTML = '<h3 style="margin-bottom:12px">🎂 Birthdays Today!</h3>';
    todayBirthdays.forEach(a => {
      const card = document.createElement('div');
      card.className = 'user-card';
      card.style.background = 'linear-gradient(135deg, rgba(15,118,110,0.1), rgba(6,182,212,0.1))';
      card.innerHTML = `
        <img src="${a.profilePic}" class="profile-pic-small" alt="${a.fullname}">
        <div style="flex:1">
          <strong>${a.fullname}</strong> (@${a.username})
          <div class="small">🎉 It's their birthday today!</div>
        </div>
        <button class="btn sendWishBtn" data-email="${a.email}">Send Wish</button>
      `;
      todayDiv.appendChild(card);
    });
    
    document.querySelectorAll('.sendWishBtn').forEach(btn => {
      btn.addEventListener('click', () => {
        const recipientEmail = btn.getAttribute('data-email');
        openChatWithUser(recipientEmail);
        // Switch to messages tab
        alumniDash.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
        alumniDash.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
        alumniDash.querySelector('[data-tab="messages"]').classList.add('active');
        document.getElementById('messagesTab').style.display = 'block';
      });
    });
  } else {
    todayDiv.innerHTML = '<p class="small">No birthdays today</p>';
  }
  
  updateUpcomingList();
}

function updateUpcomingList() {
  const ul = document.getElementById('upcomingList');
  ul.innerHTML = '';
  const daysAhead = parseInt(document.getElementById('upcomingWindow').value);
  const today = new Date();
  const end = new Date();
  end.setDate(today.getDate() + daysAhead);
  
  const alumni = (DB.get('alumni') || []).filter(a => a.approved && a.email !== alumniUser.email);
  let count = 0;
  
  alumni.forEach(a => {
    const bday = new Date(a.dob);
    bday.setFullYear(today.getFullYear());
    if (bday >= today && bday <= end) {
      count++;
      const li = document.createElement('div');
      li.className = 'list-item';
      const daysUntil = Math.ceil((bday - today) / (1000 * 60 * 60 * 24));
      li.innerHTML = `
        <div>
          <strong>${a.fullname}</strong>
          <div class="small">${bday.toLocaleDateString()} • ${daysUntil === 0 ? 'Today!' : `In ${daysUntil} day${daysUntil > 1 ? 's' : ''}`}</div>
        </div>
      `;
      ul.appendChild(li);
    }
  });
  
  if (count === 0) {
    ul.innerHTML = '<p class="small" style="text-align:center;padding:20px">No upcoming birthdays</p>';
  }
  
  document.getElementById('statUpcoming').textContent = count;
  document.getElementById('statTotal').textContent = alumni.length + 1;
}

document.getElementById('upcomingWindow').addEventListener('change', updateUpcomingList);

/* ---------- Users Tab ---------- */
function loadUsersTab() {
  const listDiv = document.getElementById('alumniUsersList');
  listDiv.innerHTML = '';
  
  const alumni = (DB.get('alumni') || []).filter(a => a.approved && a.email !== alumniUser.email);
  
  alumni.forEach(a => {
    const card = document.createElement('div');
    card.className = 'user-card';
    const isBday = isBirthdayToday(a.dob);
    card.innerHTML = `
      <img src="${a.profilePic}" class="profile-pic-small" alt="${a.fullname}">
      <div style="flex:1">
        <strong>${a.fullname}</strong> (@${a.username})
        <div class="small">${new Date(a.dob).toLocaleDateString()} ${isBday ? '🎂 Birthday today!' : ''}</div>
      </div>
      <button class="btn messageUserBtn" data-email="${a.email}">Message</button>
    `;
    listDiv.appendChild(card);
  });
  
  document.querySelectorAll('.messageUserBtn').forEach(btn => {
    btn.addEventListener('click', () => {
      const email = btn.getAttribute('data-email');
      openChatWithUser(email);
      // Switch to messages tab
      alumniDash.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
      alumniDash.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
      alumniDash.querySelector('[data-tab="messages"]').classList.add('active');
      document.getElementById('messagesTab').style.display = 'block';
    });
  });
}

/* ---------- Messages Tab ---------- */
let currentChatUser = null;

function loadMessagesTab() {
  const alumni = (DB.get('alumni') || []).filter(a => a.approved && a.email !== alumniUser.email);
  const conversationsList = document.getElementById('conversationsList');
  conversationsList.innerHTML = '';
  
  const messages = DB.get('messages') || {};
  let unreadCount = 0;
  
  alumni.forEach(a => {
    const convKey = getConversationKey(alumniUser.email, a.email);
    const conv = messages[convKey] || [];
    const lastMsg = conv[conv.length - 1];
    const unread = conv.filter(m => m.to === alumniUser.email && !m.read).length;
    unreadCount += unread;
    
    const msgPreview = document.createElement('div');
    msgPreview.className = 'message-preview';
    msgPreview.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
        <img src="${a.profilePic}" class="profile-pic-small" alt="${a.fullname}" style="width:32px;height:32px">
        <strong>${a.fullname}</strong>
        ${unread > 0 ? `<span class="notification-badge">${unread}</span>` : ''}
      </div>
      <div class="small">${lastMsg ? lastMsg.text.substring(0, 40) + '...' : 'No messages yet'}</div>
    `;
    
    msgPreview.addEventListener('click', () => openChatWithUser(a.email));
    conversationsList.appendChild(msgPreview);
  });
  
  const badge = document.getElementById('msgBadge');
  if (unreadCount > 0) {
    badge.textContent = unreadCount;
    badge.style.display = 'inline';
  } else {
    badge.style.display = 'none';
  }
}

function getConversationKey(email1, email2) {
  return [email1, email2].sort().join('_');
}

function openChatWithUser(email) {
  const alumni = DB.get('alumni') || [];
  const user = alumni.find(a => a.email === email);
  if (!user) return;
  
  currentChatUser = user;
  document.getElementById('noChat').style.display = 'none';
  document.getElementById('chatArea').style.display = 'block';
  document.getElementById('chatUserPic').src = user.profilePic;
  document.getElementById('chatUserName').textContent = user.fullname;
  document.getElementById('chatUserBday').textContent = `@${user.username} • ${new Date(user.dob).toLocaleDateString()}`;
  
  loadChatMessages();
}

function loadChatMessages() {
  if (!currentChatUser) return;
  
  const messagesDiv = document.getElementById('chatMessages');
  messagesDiv.innerHTML = '';
  
  const messages = DB.get('messages') || {};
  const convKey = getConversationKey(alumniUser.email, currentChatUser.email);
  const conversation = messages[convKey] || [];
  
  // Mark messages as read
  conversation.forEach(m => {
    if (m.to === alumniUser.email) m.read = true;
  });
  messages[convKey] = conversation;
  DB.set('messages', messages);
  
  conversation.forEach(msg => {
    const msgDiv = document.createElement('div');
    msgDiv.className = `chat-message ${msg.from === alumniUser.email ? 'sent' : 'received'}`;
    msgDiv.textContent = msg.text;
    messagesDiv.appendChild(msgDiv);
  });
  
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
  loadMessagesTab(); // Refresh badge
}

document.getElementById('sendMessageBtn').addEventListener('click', sendMessage);
document.getElementById('messageInput').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
  if (!currentChatUser) return;
  
  const input = document.getElementById('messageInput');
  const text = input.value.trim();
  if (!text) return;
  
  const messages = DB.get('messages') || {};
  const convKey = getConversationKey(alumniUser.email, currentChatUser.email);
  
  if (!messages[convKey]) messages[convKey] = [];
  
  messages[convKey].push({
    from: alumniUser.email,
    to: currentChatUser.email,
    text: text,
    timestamp: new Date().toISOString(),
    read: false
  });
  
  DB.set('messages', messages);
  input.value = '';
  loadChatMessages();
}

/* ---------- Profile Tab ---------- */
function loadProfileTab() {
  document.getElementById('profileName').value = alumniUser.fullname;
  document.getElementById('profileUsername').value = alumniUser.username;
  document.getElementById('profileEmail').value = alumniUser.email;
  document.getElementById('profileDOB').value = alumniUser.dob;
  document.getElementById('profilePicPreview').src = alumniUser.profilePic;
}

document.getElementById('changePicBtn').addEventListener('click', () => {
  document.getElementById('profilePicInput').click();
});

document.getElementById('profilePicInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (event) => {
      document.getElementById('profilePicPreview').src = event.target.result;
    };
    reader.readAsDataURL(file);
  }
});

document.getElementById('saveProfileBtn').addEventListener('click', () => {
  const newEmail = document.getElementById('profileEmail').value.trim();
  const newDOB = document.getElementById('profileDOB').value;
  const newPic = document.getElementById('profilePicPreview').src;
  
  if (!validateEmail(newEmail)) {
    alert("Please enter a valid email address");
    return;
  }
  
  const alumni = DB.get('alumni') || [];
  const idx = alumni.findIndex(a => a.email === alumniUser.email);
  
  if (idx !== -1) {
    // Check if email is taken by another user
    if (newEmail !== alumniUser.email && alumni.find(a => a.email === newEmail)) {
      alert("Email already taken by another user");
      return;
    }
    
    alumni[idx].email = newEmail;
    alumni[idx].dob = newDOB;
    alumni[idx].profilePic = newPic;
    
    DB.set('alumni', alumni);
    alumniUser = alumni[idx];
    
    alert("Profile updated successfully!");
  }
});

document.getElementById('cancelProfileBtn').addEventListener('click', loadProfileTab);

/* ---------- Birthday Reminders ---------- */
function startBirthdayReminders() {
  checkUpcomingBirthdays();
  setInterval(checkUpcomingBirthdays, 6 * 60 * 60 * 1000); // Every 6 hours
}

function checkUpcomingBirthdays() {
  const alumni = (DB.get('alumni') || []).filter(a => a.approved && a.email !== alumniUser.email);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  alumni.forEach(a => {
    const bday = new Date(a.dob);
    bday.setFullYear(today.getFullYear());
    
    const daysDiff = Math.ceil((bday - today) / (1000 * 60 * 60 * 24));
    
    if (daysDiff === 1) {
      showNotification(`🎂 Reminder: ${a.fullname}'s birthday is tomorrow!`);
    } else if (daysDiff === 0 && !isBirthdayToday(a.dob)) {
      showNotification(`🎉 Today is ${a.fullname}'s birthday!`);
    }
  });
}

function showNotification(message) {
  if (Notification.permission === 'granted') {
    new Notification('Birthday Reminder', { body: message });
  } else {
    alert(message);
  }
}

// Request notification permission
if ('Notification' in window && Notification.permission === 'default') {
  Notification.requestPermission();
}

/* ---------- Init ---------- */
// Initialize from server then start UI and polling
DB._init().then(() => {
  console.log('DB shim initialized; alumni count:', (DB.get('alumni') || []).length);
  renderAuth();
  _pollHandle = setInterval(fetchAndApplyServerAlumni, POLL_INTERVAL_MS);
}).catch(err => {
  console.warn('DB._init failed, starting UI with local fallback', err);
  renderAuth();
  _pollHandle = setInterval(fetchAndApplyServerAlumni, POLL_INTERVAL_MS);
});
