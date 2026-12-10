// StudyBuddy Supplies - Shared UI (header, footer, cart badge, auth nav)

// Navigation links for logged-out state (only login)
const NAV_LINKS_LOGGED_OUT = [
  { href: 'index.html', label: 'Home' },
  { href: 'about.html', label: 'About Us' },
  { href: 'shop.html', label: 'Products' },
  { href: 'login.html', label: 'Login' }
];

// Navigation links for logged-in customers
const NAV_LINKS_CUSTOMER = [
  { href: 'index.html', label: 'Home' },
  { href: 'shop.html', label: 'Shop' },
  { href: 'shop.html', label: 'Categories' },
  { href: 'about.html', label: 'About Us' },
  { href: 'orders.html', label: 'My Orders' }
];

// Navigation links for logged-in admins
const NAV_LINKS_ADMIN = [
  { href: 'admin/dashboard.html', label: 'Dashboard' },
  { href: 'admin/products.html', label: 'Manage Products' },
  { href: 'admin/orders.html', label: 'Manage Orders' },
  { href: 'admin/inventory.html', label: 'Inventory' },
  { href: 'admin/customers.html', label: 'Customers' },
  { href: 'admin/settings.html', label: 'Settings' }
];

function getNavLinks() {
  const user = getCurrentUser();
  if (!user) return NAV_LINKS_LOGGED_OUT;
  if (user.role === 'admin') return NAV_LINKS_ADMIN;
  return NAV_LINKS_CUSTOMER;
}

async function renderHeader() {
  await authReady;
  const header = document.getElementById('site-header');
  if (!header) return;
  const activePage = location.pathname.split('/').pop() || 'index.html';
  const isLandingPage = activePage === 'index.html';
  const isContactPage = activePage === 'contact.html';
  const user = getCurrentUser();
  if (user && user.role === 'customer') {
    if (!isLandingPage) {
      document.body.classList.remove('customer-shell');
      document.body.classList.add('customer-content-page');
      document.body.classList.toggle('customer-shop-page', activePage === 'shop.html');
      header.innerHTML = '';

      const content = document.querySelector('body > section.section .container, body > main.contact-main .container');
      if (content) {
        const backLink = content.querySelector('.customer-back-home, .back-home-btn, .contact-home-link') || document.createElement('a');
        backLink.href = 'index.html';
        backLink.className = 'customer-back-home';
        backLink.setAttribute('aria-label', 'Back to Home dashboard');
        backLink.innerHTML = '<span aria-hidden="true">←</span> Back to Home';
        const toolbar = activePage === 'shop.html' ? content.querySelector('.shop-page-toolbar') : null;
        if (!toolbar || backLink.parentElement !== toolbar) content.prepend(backLink);

        if (activePage === 'shop.html') {
          const customerName = String(user.name || 'StudyBuddy').trim();
          const accountName = content.querySelector('#shop-customer-name');
          const menuAccountName = content.querySelector('#shop-menu-account-name');
          const menuAccountPhone = content.querySelector('#shop-menu-account-phone');
          const accountAvatar = content.querySelector('#shop-account-avatar');
          if (accountName) accountName.textContent = customerName;
          if (menuAccountName) menuAccountName.textContent = customerName;
          if (menuAccountPhone) {
            menuAccountPhone.textContent = user.phone
              ? 'Phone: ' + String(user.phone)
              : 'Phone number not provided';
          }
          if (accountAvatar) accountAvatar.textContent = customerName.charAt(0).toUpperCase() || '♡';
          initShopAccountMenu(content);
        }
      }

      return;
    }

    document.body.classList.remove('customer-content-page', 'customer-shop-page');
    document.body.classList.add('customer-shell');
    const activeHref = ({
      'product-details.html': 'shop.html',
      'checkout.html': 'cart.html',
      'confirmation.html': 'orders.html'
    })[activePage] || activePage;
    const links = [
      { href: 'index.html', label: 'Home', icon: '⌂' },
      { href: 'shop.html', label: 'Shop', icon: '✿' },
      { href: 'cart.html', label: 'My Cart', icon: '♡', badge: true },
      { href: 'orders.html', label: 'My Orders', icon: '▤' },
      { href: 'about.html', label: 'About Us', icon: '✧' },
      { href: 'contact.html', label: 'Contact Us', icon: '☏' }
    ];

    header.innerHTML = `
      <aside class="dashboard-sidebar" aria-label="Customer navigation">
        <a class="dashboard-brand" href="index.html">
          <img src="images/studybuddy-logo.png.png" alt="">
          <span>StudyBuddy<small>Supplies</small></span>
        </a>
        <p class="dashboard-nav-label">YOUR SPACE</p>
        <nav class="dashboard-side-nav" aria-label="Main navigation">
          ${links.map(link => `
            <a class="dashboard-nav-link${activeHref === link.href ? ' active' : ''}" href="${link.href}"${activeHref === link.href ? ' aria-current="page"' : ''}>
              <span aria-hidden="true">${link.icon}</span>${link.label}
              ${link.badge ? '<span class="dashboard-cart-count" id="dashboard-cart-count">0</span>' : ''}
            </a>
          `).join('')}
          <span class="dashboard-nav-divider" aria-hidden="true"></span>
          <a class="dashboard-nav-link dashboard-logout-link" href="#" onclick="handleLogout(event)"><span aria-hidden="true">↪</span>Logout</a>
        </nav>
        <div class="dashboard-sidebar-note"><span aria-hidden="true">♡</span><span>Little things for<br>big ideas</span></div>
      </aside>
      <header class="dashboard-topbar">
        <div class="dashboard-topbar-note"><span class="dashboard-topbar-sparkle" aria-hidden="true">✦</span> A LITTLE SPACE FOR BIG IDEAS</div>
        <div class="dashboard-account">
          <button class="dashboard-account-button" id="dashboard-account-button" type="button" aria-expanded="false" aria-controls="dashboard-account-menu">
            <span class="dashboard-avatar" id="dashboard-avatar" aria-hidden="true"></span>
            <span class="dashboard-account-copy"><small>Welcome back</small><strong id="dashboard-customer-name"></strong></span>
            <span class="dashboard-account-chevron" aria-hidden="true">⌄</span>
          </button>
          <div class="dashboard-account-menu" id="dashboard-account-menu" hidden>
            <span class="dashboard-menu-account-name" id="dashboard-menu-account-name"></span>
            <span class="dashboard-menu-account-type">Customer account</span>
            <span class="dashboard-menu-account-type" id="dashboard-menu-account-phone"></span>
            <a href="#" onclick="handleLogout(event)"><span aria-hidden="true">↪</span> Logout</a>
          </div>
        </div>
      </header>
    `;

    const customerName = String(user.name || 'StudyBuddy').trim();
    header.querySelector('#dashboard-customer-name').textContent = customerName;
    header.querySelector('#dashboard-menu-account-name').textContent = customerName;
    header.querySelector('#dashboard-menu-account-phone').textContent = user.phone
      ? 'Phone: ' + String(user.phone)
      : 'Phone number not provided';
    header.querySelector('#dashboard-avatar').textContent = customerName.charAt(0).toUpperCase() || '♡';
    initCustomerAccountMenu(header);
    updateCartBadge();

    return;
  }

  document.body.classList.remove('customer-shell', 'customer-content-page', 'customer-shop-page');
  const isCustomerDashboard = isLandingPage && user && user.role === 'customer';
  const usesPublicNav = (isLandingPage && !isCustomerDashboard) || isContactPage;
  const links = isCustomerDashboard ? [
    { href: 'index.html', label: 'Home' },
    { href: 'shop.html', label: 'Shop' },
    { href: 'about.html', label: 'About' },
    { href: 'orders.html', label: 'My Orders' }
  ] : usesPublicNav ? [
    { href: 'index.html', label: 'Home' },
    { href: 'shop.html', label: 'Shop' },
    { href: 'about.html', label: 'About' },
    { href: 'contact.html', label: 'Contact' }
  ] : getNavLinks();

  let logoutHtml = '';
  if (user) {
    logoutHtml = `
      <a href="#" class="cart-link logout-link" onclick="handleLogout(event)">
        Logout
      </a>
    `;
  }
  const loginHtml = usesPublicNav ? '<a href="login.html" class="login-button">Login</a>' : '';

  header.innerHTML = `
    <header class="site-header">
      <div class="header-inner">
        <a href="${user && user.role === 'admin' ? 'admin/dashboard.html' : 'index.html'}" class="logo"><img src="images/studybuddy-logo.png.png" alt="StudyBuddy Supplies logo" class="logo-img">StudyBuddy<span>Supplies</span></a>
        <nav class="main-nav">
          <ul>
            ${links.map(link => `
              <li><a href="${link.href}" class="${activePage === link.href ? 'active' : ''}">${link.label}</a></li>
            `).join('')}
          </ul>
          ${usesPublicNav ? '' : `
            <a href="cart.html" class="cart-link">
              My Cart <span class="cart-badge" id="cart-badge">0</span>
            </a>
          `}
          ${loginHtml}
          ${logoutHtml}
        </nav>
        <button class="nav-toggle" aria-label="Toggle menu">&#9776;</button>
      </div>
    </header>

    <button class="floating-cart" aria-label="Open shopping cart" onclick="location.href='cart.html'">
      <svg class="cart-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path fill="#fff" d="M6 2c-1.1 0-1.99.9-1.99 2L4 4c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2H6zm0 2c1.1 0 2 .9 2 2v1h6c1.1 0 2 .9 2 2s-.9 2-2 2H8c-1.1 0-2-.9-2-2s.9-2 2-2v-1c0-1.1.9-2 2-2zm7 7c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM4 6h2c1.1 0 2 .9 2 2s-.9 2-2 2H4c-1.1 0-2-.9-2-2s.9-2 2-2zm16 10c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2z"/>
      </svg>
      <span class="floating-cart-badge" id="floating-cart-badge">0</span>
    </button>
  `;
  initMobileMenu();
  updateCartBadge();
}

function initCustomerAccountMenu(header) {
  const accountButton = header.querySelector('#dashboard-account-button');
  const accountMenu = header.querySelector('#dashboard-account-menu');
  if (!accountButton || !accountMenu) return;

  accountButton.addEventListener('click', () => {
    const isExpanded = accountButton.getAttribute('aria-expanded') === 'true';
    accountButton.setAttribute('aria-expanded', String(!isExpanded));
    accountMenu.hidden = isExpanded;
  });

  document.addEventListener('click', event => {
    if (!event.target.closest('.dashboard-account')) {
      accountButton.setAttribute('aria-expanded', 'false');
      accountMenu.hidden = true;
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      accountButton.setAttribute('aria-expanded', 'false');
      accountMenu.hidden = true;
      accountButton.focus();
    }
  });
}

function initShopAccountMenu(content) {
  const account = content.querySelector('#shop-customer-account');
  const accountButton = content.querySelector('#shop-account-button');
  const accountMenu = content.querySelector('#shop-account-menu');
  if (!account || !accountButton || !accountMenu) return;

  accountButton.addEventListener('click', () => {
    const isExpanded = accountButton.getAttribute('aria-expanded') === 'true';
    accountButton.setAttribute('aria-expanded', String(!isExpanded));
    accountMenu.hidden = isExpanded;
  });

  document.addEventListener('click', event => {
    if (!account.contains(event.target)) {
      accountButton.setAttribute('aria-expanded', 'false');
      accountMenu.hidden = true;
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && accountButton.getAttribute('aria-expanded') === 'true') {
      accountButton.setAttribute('aria-expanded', 'false');
      accountMenu.hidden = true;
      accountButton.focus();
    }
  });
}

async function renderFooter() {
  await authReady;
  const footer = document.getElementById('site-footer');
  if (!footer) return;
  const footerMessage = document.body.classList.contains('customer-shop-page')
    ? 'Your One-Stop Shop for School Essentials! ♡'
    : 'Your friendly neighborhood school supplies shop.';
  footer.innerHTML = `
    <footer class="site-footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <div class="logo">StudyBuddy<span>Supplies</span></div>
          <p>${footerMessage}</p>
        </div>
        <div class="footer-hours">
          <h4>Hours</h4>
          <p>Mon - Fri: 8:00 AM - 5:00 PM</p>
          <p>Sat: 9:00 AM - 3:00 PM</p>
          <p>Sunday: Closed</p>
        </div>
      </div>
      <div class="footer-bottom">
        <p>&copy; 2026 StudyBuddy Supplies. Customer orders are saved securely in Supabase.</p>
      </div>
    </footer>
  `;
}

function updateCartBadge() {
  const count = typeof getItemCount === 'function' ? getItemCount() : 0;
  const dashboardBadge = document.getElementById('dashboard-cart-count');
  const navBadge = document.getElementById('cart-badge');
  const floatBadge = document.getElementById('floating-cart-badge');
  if (dashboardBadge) dashboardBadge.textContent = count;
  if (navBadge) {
    navBadge.textContent = count;
    navBadge.style.display = count > 0 ? 'inline-block' : 'none';
  }
  if (floatBadge) {
    floatBadge.textContent = count;
    floatBadge.style.display = count > 0 ? 'flex' : 'none';
  }
}

function initMobileMenu() {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('.main-nav');
  if (!toggle || !nav) return;
  toggle.addEventListener('click', () => {
    nav.classList.toggle('open');
  });
}

async function handleLogout(e) {
  e.preventDefault();
  if (confirm('Log out?')) {
    try {
      await logout();
      location.href = 'login.html';
    } catch (error) {
      alert(error.message || 'We could not log you out. Please try again.');
    }
  }
}
