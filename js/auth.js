// StudyBuddy Supplies - Customer authentication uses the XAMPP PHP API.

const CUSTOMER_AUTH_ENDPOINT = new URL('../customer_auth.php', document.currentScript.src).href;
let currentCustomer = null;
let currentAdmin = null;
let authInitializationError = null;

function getSession() {
  const user = currentAdmin || currentCustomer;
  return user ? { loggedIn: true, user } : null;
}

function setSession(user) {
  if (user && user.role === 'customer') {
    currentCustomer = user;
    currentAdmin = null;
  } else if (user && user.role === 'admin') {
    currentAdmin = user;
    currentCustomer = null;
  } else {
    return null;
  }
  return { loggedIn: true, user };
}

function clearSession() {
  currentCustomer = null;
  currentAdmin = null;
}

function isLoggedIn() {
  return getSession() !== null;
}

function getCurrentUser() {
  const session = getSession();
  return session ? session.user : null;
}

function isAdmin() {
  const user = getCurrentUser();
  return Boolean(user && user.role === 'admin');
}

function isCustomer() {
  const user = getCurrentUser();
  return Boolean(user && user.role === 'customer');
}

function getAuthInitializationError() {
  return authInitializationError;
}

async function requestCustomerAuth(action, method, data) {
  const options = {
    method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json' }
  };
  if (data) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }

  const response = await fetch(CUSTOMER_AUTH_ENDPOINT + '?action=' + encodeURIComponent(action), options);
  let result;
  try {
    result = await response.json();
  } catch (error) {
    return { ok: false, message: 'The authentication server returned an invalid response.' };
  }

  if (!response.ok || !result || result.ok !== true) {
    return {
      ok: false,
      message: result && result.message
        ? result.message
        : 'The authentication server could not complete your request.'
    };
  }
  return result;
}

async function restoreCustomerSession() {
  const result = await requestCustomerAuth('session', 'GET');
  if (!result.ok) {
    throw new Error(result.message);
  }
  currentCustomer = result.user && result.user.role === 'customer' ? result.user : null;
  currentAdmin = result.user && result.user.role === 'admin' ? result.user : null;
}

const authReady = restoreCustomerSession().catch(error => {
  authInitializationError = error;
});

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
  if (!/^(?:09\d{9}|\+639\d{9})$/.test(normalizedPhone)) {
    return { ok: false, message: 'Enter a valid Philippine number, such as 09XXXXXXXXX or +639XXXXXXXXX.' };
  }
  if (!emailPattern.test(accountEmail)) {
    return { ok: false, message: 'Please enter a valid email address.' };
  }
  if (accountPassword.length < 8 || accountPassword.length > 72) {
    return { ok: false, message: 'Your password must be between 8 and 72 characters.' };
  }

  try {
    return await requestCustomerAuth('register', 'POST', {
      fullName: name,
      username: accountUsername,
      phone: accountPhone,
      email: accountEmail,
      password: accountPassword
    });
  } catch (error) {
    return { ok: false, message: 'Could not connect to account storage. Please try again.' };
  }
}

async function login(email, password) {
  const identifier = String(email || '').trim();
  const pass = String(password || '');
  if (!identifier || !pass) {
    return { ok: false, message: 'Email and password are required.' };
  }

  try {
    const result = await requestCustomerAuth('login', 'POST', {
      email: identifier.toLowerCase(),
      password: pass
    });
    return result;
  } catch (error) {
    return { ok: false, message: 'Could not connect to account storage. Please try again.' };
  }
}

async function logout() {
  const user = getCurrentUser();
  if (!user) {
    clearSession();
    return;
  }

  const result = await requestCustomerAuth('logout', 'POST', {});
  if (!result.ok) {
    throw new Error(result.message);
  }
  clearSession();
}
