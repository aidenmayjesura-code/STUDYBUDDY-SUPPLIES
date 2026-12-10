// Browser-only demo authentication. This is not suitable for protecting a public admin panel.

const SESSION_STORAGE_KEY = 'studyBuddy_session';
const CUSTOMER_STORAGE_KEY = 'studyBuddy_customers';
const authReady = Promise.resolve();

function getSession() {
  try {
    const stored = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored);
    return session && session.loggedIn && session.user ? session : null;
  } catch (error) {
    return null;
  }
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
  return Boolean(user && user.role === 'admin');
}

function isCustomer() {
  const user = getCurrentUser();
  return Boolean(user && user.role === 'customer');
}

function getAuthInitializationError() {
  return null;
}

function getRegisteredCustomers() {
  let stored;
  try {
    stored = localStorage.getItem(CUSTOMER_STORAGE_KEY);
  } catch (error) {
    return { ok: false, message: 'Your browser could not access saved accounts. Check your browser storage settings.' };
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
      return { ok: false, message: 'Saved account data is invalid and was not changed.' };
    }
    return { ok: true, customers };
  } catch (error) {
    return { ok: false, message: 'Saved account data could not be read and was not changed.' };
  }
}

function signup(fullName, username, phone, email, password) {
  const name = String(fullName || '').trim();
  const accountUsername = String(username || '').trim();
  const accountPhone = String(phone || '').trim();
  const accountEmail = String(email || '').trim().toLowerCase();
  const accountPassword = String(password || '');
  const normalizedPhone = accountPhone.replace(/[\s()-]/g, '');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  if (accountPassword.length < 8 || accountPassword.length > 72) {
    return { ok: false, message: 'Your password must be between 8 and 72 characters.' };
  }

  const result = getRegisteredCustomers();
  if (!result.ok) return result;

  const usernameKey = accountUsername.toLowerCase();
  if (result.customers.some(customer =>
    customer.username.toLowerCase() === usernameKey || customer.email.toLowerCase() === accountEmail
  )) {
    return { ok: false, message: 'That username or email is already registered. Please log in or use different details.' };
  }

  const customer = {
    name,
    username: accountUsername,
    phone: normalizedPhone,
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
    user: {
      name: customer.name,
      username: customer.username,
      phone: customer.phone,
      email: customer.email,
      role: 'customer'
    },
    message: 'Account created. You can now log in.'
  };
}

function login(identifier, password, role = 'customer') {
  const usernameOrEmail = String(identifier || '').trim();
  const pass = String(password || '');
  if (!usernameOrEmail || !pass) {
    return { ok: false, message: 'Username/email and password are required.' };
  }

  if (role === 'admin') {
    return {
      ok: true,
      user: {
        name: usernameOrEmail,
        username: usernameOrEmail,
        email: usernameOrEmail.includes('@') ? usernameOrEmail.toLowerCase() : '',
        role: 'admin'
      }
    };
  }

  const result = getRegisteredCustomers();
  if (!result.ok) return result;

  const identifierKey = usernameOrEmail.toLowerCase();
  const customer = result.customers.find(account =>
    (account.username.toLowerCase() === identifierKey || account.email.toLowerCase() === identifierKey) &&
    account.password === pass &&
    account.role === 'customer'
  );
  if (!customer) {
    return { ok: false, message: 'We could not find a customer account with those details.' };
  }

  return {
    ok: true,
    user: {
      name: customer.name,
      username: customer.username,
      phone: customer.phone || '',
      email: customer.email,
      role: 'customer'
    }
  };
}

function logout() {
  clearSession();
}
