// StudyBuddy Supplies - shared order history and tracking through Supabase.

const ORDER_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled', 'Ready for Pickup', 'Completed'];
const ORDER_TRACKING_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered'];
let orderCache = [];

function mapOrder(row) {
  return { ...row, date: row.date || row.created_at, total: Number(row.total) };
}

async function loadOrders() {
  await authReady;
  const user = getCurrentUser();
  if (!user) {
    orderCache = [];
    return orderCache;
  }

  const client = await supabaseReady;
  let query = client.from('orders').select('*').order('date', { ascending: false });
  if (!isAdmin()) query = query.eq('user_id', user.id);
  const { data, error } = await query;
  if (error) throw error;
  orderCache = data.map(mapOrder);
  window.dispatchEvent(new Event('ordersUpdated'));
  return orderCache;
}

const ordersReady = loadOrders();
const dataReady = Promise.all([
  authReady,
  typeof productsReady === 'undefined' ? Promise.resolve() : productsReady,
  ordersReady
]);

function getOrders() {
  return orderCache.slice();
}

function generateOrderNumber() {
  const date = new Date();
  const year = String(date.getFullYear()).slice(-2);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const random = String(Math.floor(Math.random() * 9000 + 1000));
  return 'SB' + year + month + day + random;
}

async function placeOrder(customerInfo, items) {
  const user = getCurrentUser();
  if (!user || user.role !== 'customer') {
    throw new Error('Please sign in with a customer account to place an order.');
  }
  const client = await supabaseReady;
  const requestedItems = items.map(item => ({
    id: item.product.id,
    name: item.product.name,
    image: item.product.image || '',
    color: item.color,
    size: item.size,
    qty: item.qty
  }));
  const { data, error } = await client.rpc('place_order', {
    p_number: generateOrderNumber(),
    p_customer: customerInfo,
    p_items: requestedItems
  });
  if (error) throw error;

  const savedOrder = Array.isArray(data) ? data[0] : data;
  if (!savedOrder) throw new Error('Supabase did not return the saved order.');
  const order = mapOrder(savedOrder);
  orderCache.unshift(order);
  await loadProducts();
  window.dispatchEvent(new Event('ordersUpdated'));
  return order;
}

function getOrder(number) {
  return orderCache.find(order => order.number === number);
}

function getOrdersForCurrentCustomer() {
  const user = getCurrentUser();
  if (!user || user.role !== 'customer') return [];
  return orderCache.filter(order => order.user_id === user.id);
}

async function updateOrderStatus(orderNumber, newStatus) {
  if (!isAdmin()) throw new Error('Only the authorized administrator can update order status.');
  if (!ORDER_STATUSES.includes(newStatus)) throw new Error('Invalid order status.');
  const client = await supabaseReady;
  const { data, error } = await client.from('orders')
    .update({ status: newStatus })
    .eq('number', orderNumber)
    .select()
    .single();
  if (error) throw error;
  const updated = mapOrder(data);
  orderCache = orderCache.map(order => order.number === orderNumber ? updated : order);
  await loadProducts();
  window.dispatchEvent(new Event('ordersUpdated'));
  return true;
}

async function deleteOrder(orderNumber) {
  if (!isAdmin()) throw new Error('Only the authorized administrator can delete orders.');
  const client = await supabaseReady;
  const { error } = await client.from('orders').delete().eq('number', orderNumber);
  if (error) throw error;
  orderCache = orderCache.filter(order => order.number !== orderNumber);
  await loadProducts();
  window.dispatchEvent(new Event('ordersUpdated'));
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
