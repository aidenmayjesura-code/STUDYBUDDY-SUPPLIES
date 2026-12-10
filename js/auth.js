// StudyBuddy Supplies - Supabase authentication for GitHub Pages.

const STUDYBUDDY_ADMIN_EMAIL = 'studdybuddysupplies@gmail.com';
const AUTH_SCRIPT_URL = document.currentScript ? document.currentScript.src : location.href;
let currentUser = null;
let authInitializationError = null;
let supabaseClient = null;

async function loadSupabaseClient() {
  if (!window.STUDYBUDDY_SUPABASE_CONFIG) {
    await new Promise((resolve, reject) => {
      const configScript = document.createElement('script');
      configScript.src = new URL('supabase-config.js', AUTH_SCRIPT_URL).href;
      configScript.onload = resolve;
      configScript.onerror = () => reject(new Error('Could not load js/supabase-config.js.'));
      document.head.appendChild(configScript);
    });
  }
  const config = window.STUDYBUDDY_SUPABASE_CONFIG || {};
  if (!config.url || !config.anonKey) {
    return Promise.reject(new Error('Supabase is not configured. Add your project URL and publishable anon key in js/supabase-config.js.'));
  }
  if (/service[_-]?role|secret/i.test(config.anonKey)) {
    return Promise.reject(new Error('The Supabase service-role/secret key must never be used in frontend code.'));
  }
  if (!window.supabase) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
      script.async = true;
      script.onload = () => {
        if (!window.supabase || typeof window.supabase.createClient !== 'function') {
          reject(new Error('The Supabase browser library could not be initialized.'));
          return;
        }
        resolve(window.supabase.createClient(config.url, config.anonKey));
      };
      script.onerror = () => reject(new Error('Could not load the Supabase browser library.'));
      document.head.appendChild(script);
    });
  }
  return Promise.resolve(window.supabase.createClient(config.url, config.anonKey));
}

const supabaseReady = loadSupabaseClient().then(client => {
  supabaseClient = client;
  return client;
});

function normalizeAuthUser(user) {
  if (!user || !user.email) return null;
  const email = String(user.email).trim().toLowerCase();
  const appMetadata = user.app_metadata || {};
  const userMetadata = user.user_metadata || {};
  const adminRole = appMetadata.role === 'admin';
  if (adminRole && email !== STUDYBUDDY_ADMIN_EMAIL) return null;
  if (email === STUDYBUDDY_ADMIN_EMAIL && !adminRole) return null;

  return {
    id: user.id,
    name: String(userMetadata.full_name || userMetadata.name || (adminRole ? 'Administrator' : 'StudyBuddy')),
    username: String(userMetadata.username || ''),
    phone: String(userMetadata.phone || ''),
    email,
    role: adminRole ? 'admin' : 'customer'
  };
}

async function restoreAuthSession() {
  const client = await supabaseReady;
  const { data, error } = await client.auth.getSession();
  if (error) throw error;

  const sessionUser = data.session && data.session.user;
  if (!sessionUser) return;
  currentUser = normalizeAuthUser(sessionUser);
  if (!currentUser) {
    await client.auth.signOut();
    throw new Error('This account is not authorized for the requested StudyBuddy Supplies role.');
  }
}

const authReady = restoreAuthSession().catch(error => {
  authInitializationError = error;
});

function getSession() {
  return currentUser ? { loggedIn: true, user: currentUser } : null;
}

function clearSession() {
  currentUser = null;
}

function isLoggedIn() {
  return currentUser !== null;
}

function getCurrentUser() {
  return currentUser;
}

function isAdmin() {
  return Boolean(currentUser && currentUser.role === 'admin' && currentUser.email === STUDYBUDDY_ADMIN_EMAIL);
}

function isCustomer() {
  return Boolean(currentUser && currentUser.role === 'customer');
}

function getAuthInitializationError() {
  return authInitializationError;
}

function authErrorMessage(error) {
  const message = error && error.message ? error.message : 'Could not connect to account storage. Please try again.';
  if (/already registered|user already exists/i.test(message)) {
    return 'That email is already registered. Please log in.';
  }
  if (/invalid login credentials/i.test(message)) {
    return 'Email or password is incorrect.';
  }
  return message;
}

async function signup(fullName, username, phone, email, password) {
  const name = String(fullName || '').trim();
  const accountUsername = String(username || '').trim();
  const accountPhone = String(phone || '').trim();
  const accountEmail = String(email || '').trim().toLowerCase();
  const accountPassword = String(password || '');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const normalizedPhone = accountPhone.replace(/[\s()-]/g, '');

  if (!name || !accountUsername || !accountPhone || !accountEmail || !accountPassword) {
    return { ok: false, message: 'Please complete all fields.' };
  }
  if (name.length > 255 || accountUsername.length > 50) {
    return { ok: false, message: 'Your name or username is too long.' };
  }
  if (!/^(?:09\d{9}|\+639\d{9})$/.test(normalizedPhone)) {
    return { ok: false, message: 'Enter a valid Philippine number, such as 09XXXXXXXXX or +639XXXXXXXXX.' };
  }
  if (!emailPattern.test(accountEmail)) {
    return { ok: false, message: 'Please enter a valid email address.' };
  }
  if (accountEmail === STUDYBUDDY_ADMIN_EMAIL) {
    return { ok: false, message: 'That email is reserved for the administrator.' };
  }
  if (accountPassword.length < 8 || accountPassword.length > 72) {
    return { ok: false, message: 'Your password must be between 8 and 72 characters.' };
  }

  try {
    const client = await supabaseReady;
    const { error } = await client.auth.signUp({
      email: accountEmail,
      password: accountPassword,
      options: {
        data: {
          full_name: name,
          username: accountUsername,
          phone: normalizedPhone
        },
        emailRedirectTo: new URL('login.html', document.baseURI).href
      }
    });
    if (error) throw error;
    return { ok: true, message: 'Your account was created successfully. Check your email if confirmation is enabled.' };
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) };
  }
}

async function login(email, password) {
  const identifier = String(email || '').trim().toLowerCase();
  const pass = String(password || '');
  if (!identifier || !pass) {
    return { ok: false, message: 'Email and password are required.' };
  }

  try {
    const client = await supabaseReady;
    const { data, error } = await client.auth.signInWithPassword({
      email: identifier,
      password: pass
    });
    if (error) throw error;

    const user = normalizeAuthUser(data.user);
    if (!user) {
      await client.auth.signOut();
      return { ok: false, message: 'This account does not have an authorized StudyBuddy Supplies role.' };
    }
    currentUser = user;
    return { ok: true, user };
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) };
  }
}

async function logout() {
  const client = await supabaseReady;
  const { error } = await client.auth.signOut();
  if (error) throw error;
  clearSession();
}
