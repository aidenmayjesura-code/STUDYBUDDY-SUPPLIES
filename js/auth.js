// StudyBuddy Supplies - Authentication (frontend demo only)
// Session is stored in localStorage. This is NOT secure authentication;
// it is suitable for a single-browser demonstration only.

const SESSION_STORAGE_KEY = 'studyBuddy_session';
const CUSTOMER_STORAGE_KEY = 'studyBuddy_customers';

function getSession() {
  try {
    const stored = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored);
    if (session && session.loggedIn && session.user) return session;
  } catch (e) {
    // ignore parse errors
  }
  return null;
}

function setSession(user) {
  const session = { loggedIn: true, user, loginTime: new Date().toISOString() };
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

function clearSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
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
  return user && user.role === 'admin';
}

function isCustomer() {
  const user = getCurrentUser();
  return user && user.role === 'customer';
}

function getRegisteredCustomers() {
  let stored;
  try {
    stored = localStorage.getItem(CUSTOMER_STORAGE_KEY);
  } catch (error) {
    return { ok: false, message: 'Your browser could not access saved accounts. Please check your browser storage settings.' };
  }

  if (!stored) return { ok: true, customers: [] };

  try {
    const customers = JSON.parse(stored);
    if (!Array.isArray(customers) || !customers.every(customer =>
      customer &&
      typeof customer === 'object' &&
      typeof customer.name === 'string' &&
      typeof customer.username === 'string' &&
      typeof customer.email === 'string' &&
      typeof customer.password === 'string' &&
      customer.role === 'customer'
    )) {
      return { ok: false, message: 'Saved account data is invalid. Please clear the demo account data and try again.' };
    }
    return { ok: true, customers };
  } catch (error) {
    return { ok: false, message: 'Saved account data could not be read. Please clear the demo account data and try again.' };
  }
}

function signup(fullName, username, email, password) {
  const name = String(fullName || '').trim();
  const accountUsername = String(username || '').trim();
  const accountEmail = String(email || '').trim().toLowerCase();
  const accountPassword = String(password || '');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!name || !accountUsername || !accountEmail || !accountPassword) {
    return { ok: false, message: 'Please complete all fields.' };
  }
  if (!emailPattern.test(accountEmail)) {
    return { ok: false, message: 'Please enter a valid email address.' };
  }
  if (accountPassword.length < 8) {
    return { ok: false, message: 'Your password must be at least 8 characters.' };
  }

  const result = getRegisteredCustomers();
  if (!result.ok) return result;

  const normalizedUsername = accountUsername.toLowerCase();
  const alreadyRegistered = result.customers.some(customer =>
    String(customer.username || '').toLowerCase() === normalizedUsername ||
    String(customer.email || '').toLowerCase() === accountEmail
  );
  if (alreadyRegistered) {
    return { ok: false, message: 'That username or email is already registered. Please log in or use different details.' };
  }

  const customer = {
    name,
    username: accountUsername,
    email: accountEmail,
    password: accountPassword,
    role: 'customer'
  };

  try {
    localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify([...result.customers, customer]));
  } catch (error) {
    return { ok: false, message: 'Your account could not be saved in this browser. Check available storage and try again.' };
  }

  return {
    ok: true,
    user: { name: customer.name, username: customer.username, email: customer.email, role: 'customer' }
  };
}

function login(username, password, role = 'customer') {
  const user = String(username).trim();
  const pass = role === 'admin' ? String(password).trim() : String(password);
  if (!user || !pass) {
    return { ok: false, message: 'Username and password are required.' };
  }

  if (role === 'admin') {
    return { ok: true, user: { name: user, role: 'admin' } };
  }

  const result = getRegisteredCustomers();
  if (!result.ok) return result;

  const identifier = user.toLowerCase();
  const customer = result.customers.find(account =>
    (String(account.username || '').toLowerCase() === identifier ||
      String(account.email || '').toLowerCase() === identifier) &&
    account.password === pass &&
    account.role === 'customer'
  );
  if (!customer) {
    return { ok: false, message: 'We could not find a customer account with those details.' };
  }

  return {
    ok: true,
    user: { name: customer.name, username: customer.username, email: customer.email, role: 'customer' }
  };
}

function logout() {
  clearSession();
}
