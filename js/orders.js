// StudyBuddy Supplies - browser-local orders and tracking.

const ORDER_STORAGE_KEY = 'studyBuddy_orders';
const ORDER_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled', 'Ready for Pickup', 'Completed'];
const ORDER_TRACKING_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered'];
let orderCache = [];

function mapOrder(order) {
  return {
    ...order,
    date: order.date || order.created_at,
    total: Number(order.total),
    stockReduced: order.stockReduced === undefined
      ? order.stock_reduced !== false
      : order.stockReduced
  };
}

function loadOrders() {
  const stored = localStorage.getItem(ORDER_STORAGE_KEY);
  if (stored === null) {
    orderCache = [];
  } else {
    let parsed;
    try {
      parsed = JSON.parse(stored);
    } catch (error) {
      throw new Error('Saved order data could not be read and was not changed.');
    }
    if (!Array.isArray(parsed)) {
      throw new Error('Saved order data is invalid and was not changed.');
    }
    orderCache = parsed.map(mapOrder);
  }
  window.dispatchEvent(new Event('ordersUpdated'));
  return orderCache;
}

function saveOrders(nextOrders) {
  localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(nextOrders));
  orderCache = nextOrders;
  window.dispatchEvent(new Event('ordersUpdated'));
}

const ordersReady = Promise.resolve().then(loadOrders);
const dataReady = Promise.all([authReady, productsReady, ordersReady]);

function getOrders() {
  return orderCache.slice();
}

function generateOrderNumber() {
  let number;
  do {
    const date = new Date();
    const year = String(date.getFullYear()).slice(-2);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const random = String(Math.floor(Math.random() * 9000 + 1000));
    number = 'SB' + year + month + day + random;
  } while (orderCache.some(order => order.number === number));
  return number;
}

function commitOrderChanges(nextOrders, stockChanges) {
  if (stockChanges.length) adjustStockBulk(stockChanges);
  try {
    saveOrders(nextOrders);
  } catch (error) {
    if (stockChanges.length) {
      try {
        adjustStockBulk(stockChanges.map(change => ({ id: change.id, delta: -change.delta })));
      } catch (rollbackError) {
        throw new Error(`${error.message} Stock rollback also failed: ${rollbackError.message}`);
      }
    }
    throw error;
  }
}

async function placeOrder(customerInfo, items) {
  const user = getCurrentUser();
  if (!user || user.role !== 'customer') {
    throw new Error('Please sign in with a customer account to place an order.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const stockTotals = new Map();
  const savedItems = items.map(item => {
    const product = getProduct(item.product && item.product.id);
    const quantity = Math.floor(Number(item.qty));
    if (!product) throw new Error(`Product "${item.product && item.product.name || 'Unknown'}" not found.`);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`Enter a valid quantity for ${product.name}.`);
    }
    stockTotals.set(product.id, (stockTotals.get(product.id) || 0) + quantity);

    const unitPrice = Number(item.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`The price for ${product.name} is invalid.`);
    }
    return {
      id: product.id,
      name: product.name,
      image: product.image || '',
      color: item.color || null,
      size: item.size || null,
      unitPrice,
      qty: quantity,
      price: unitPrice,
      subtotal: unitPrice * quantity
    };
  });

  const stockChanges = Array.from(stockTotals, ([id, quantity]) => ({ id, delta: -quantity }));
  const order = {
    number: generateOrderNumber(),
    date: new Date().toISOString(),
    status: 'Pending',
    stockReduced: true,
    customer: customerInfo,
    customerAccount: {
      username: user.username || '',
      email: user.email || ''
    },
    user_id: user.id || user.email || user.username,
    items: savedItems,
    total: savedItems.reduce((sum, item) => sum + item.subtotal, 0)
  };
  commitOrderChanges([order, ...orderCache], stockChanges);
  return order;
}

function getOrder(number) {
  return orderCache.find(order => order.number === number);
}

function getOrdersForCurrentCustomer() {
  const user = getCurrentUser();
  if (!user || user.role !== 'customer') return [];

  const username = String(user.username || '').trim().toLowerCase();
  const email = String(user.email || '').trim().toLowerCase();
  return orderCache.filter(order => {
    if (user.id && order.user_id === user.id) return true;
    const account = order.customerAccount || {};
    return (email && String(account.email || '').trim().toLowerCase() === email) ||
      (username && String(account.username || '').trim().toLowerCase() === username);
  });
}

function updateOrderStatus(orderNumber, newStatus) {
  if (!isAdmin()) throw new Error('Only an administrator can update order status.');
  if (!ORDER_STATUSES.includes(newStatus)) throw new Error('Invalid order status.');
  const order = getOrder(orderNumber);
  if (!order) throw new Error('Order not found.');
  if (order.status === newStatus) return true;

  const stockChanges = [];
  if (newStatus === 'Cancelled' && order.stockReduced) {
    for (const item of order.items) stockChanges.push({ id: item.id, delta: item.qty });
  } else if (order.status === 'Cancelled' && newStatus !== 'Cancelled' && !order.stockReduced) {
    for (const item of order.items) stockChanges.push({ id: item.id, delta: -item.qty });
  }

  const updatedOrder = {
    ...order,
    status: newStatus,
    stockReduced: newStatus === 'Cancelled' ? false : true
  };
  commitOrderChanges(
    orderCache.map(saved => saved.number === orderNumber ? updatedOrder : saved),
    stockChanges
  );
  return true;
}

function deleteOrder(orderNumber) {
  if (!isAdmin()) throw new Error('Only an administrator can delete orders.');
  const order = getOrder(orderNumber);
  if (!order) throw new Error('Order not found.');
  const stockChanges = order.stockReduced && order.status !== 'Cancelled'
    ? order.items.map(item => ({ id: item.id, delta: item.qty }))
    : [];
  commitOrderChanges(orderCache.filter(saved => saved.number !== orderNumber), stockChanges);
}

function getOrderTrackingIndex(status) {
  if (status === 'Ready for Pickup') return ORDER_TRACKING_STATUSES.indexOf('Preparing');
  if (status === 'Completed') return ORDER_TRACKING_STATUSES.indexOf('Delivered');
  return ORDER_TRACKING_STATUSES.indexOf(status);
}

function formatOrderDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getCustomers() {
  const customers = new Map();
  for (const order of orderCache) {
    const key = order.user_id || order.number;
    if (!customers.has(key)) {
      customers.set(key, {
        name: order.customer && order.customer.name || 'Unknown',
        contact: order.customer && order.customer.contact || '',
        address: order.customer && order.customer.address || '',
        orders: []
      });
    }
    customers.get(key).orders.push(order);
  }
  return Array.from(customers.values()).map(customer => ({
    ...customer,
    orderCount: customer.orders.length,
    totalSpent: customer.orders.reduce((sum, order) => sum + order.total, 0)
  }));
}

function getTotalSales() {
  return orderCache
    .filter(order => order.status === 'Delivered' || order.status === 'Completed')
    .reduce((sum, order) => sum + order.total, 0);
}

function getPendingOrders() {
  return orderCache.filter(order => order.status === 'Pending');
}

function getCompletedOrders() {
  return orderCache.filter(order => order.status === 'Delivered' || order.status === 'Completed');
}
