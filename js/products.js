// StudyBuddy Supplies - shared Supabase product catalog.

const LOW_STOCK_THRESHOLD = 10;

const CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'writing', name: 'Writing' },
  { id: 'paper', name: 'Paper' },
  { id: 'art', name: 'Art' },
  { id: 'tools', name: 'Tools' },
  { id: 'bags', name: 'Bags' }
];

let products = [];

function mapProduct(row) {
  return {
    ...row,
    price: Number(row.price),
    stock: Number(row.stock),
    variants: row.variants || { colors: null, sizes: null }
  };
}

async function loadProducts() {
  const client = await supabaseReady;
  const { data, error } = await client.from('products').select('*').order('name');
  if (error) throw error;
  products = data.map(mapProduct);
  window.dispatchEvent(new Event('productsUpdated'));
  return products;
}

const productsReady = loadProducts();

function getProducts() {
  return products;
}

function getProduct(id) {
  return products.find(product => product.id === id);
}

function getProductsByCategory(categoryId) {
  if (categoryId === 'all') return products;
  return products.filter(product => product.category === categoryId);
}

function formatPrice(amount) {
  return '₱' + Number(amount).toFixed(2);
}

function resolveImagePath(image) {
  const source = typeof image === 'string' ? image.trim() : '';
  if (/^(?:data:image\/|https?:\/\/|blob:)/i.test(source)) return source;

  const isAdminPage = location.pathname.includes('/admin/');
  const relativePath = source
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/^(?:\.\/)+/, '');
  return (isAdminPage ? '../' : '') + (relativePath || 'images/placeholder.svg');
}

function showProductImageFallback(imageElement) {
  imageElement.onerror = null;
  imageElement.src = resolveImagePath('images/placeholder.svg');
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function validateProduct({ name, price, stock, category }) {
  if (!name || !String(name).trim()) throw new Error('Product name is required.');
  const parsedPrice = Number(price);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
    throw new Error('Price must be a valid non-negative number.');
  }
  const parsedStock = Math.floor(Number(stock));
  if (!Number.isFinite(parsedStock) || parsedStock < 0) {
    throw new Error('Stock must be a valid non-negative whole number.');
  }
  if (!category) throw new Error('Category is required.');
  return {
    name: String(name).trim(),
    price: parsedPrice,
    stock: parsedStock,
    category: String(category)
  };
}

async function uploadProductImage(file) {
  if (!file || file.size > 2 * 1024 * 1024) {
    throw new Error('Image must be no larger than 2 MB.');
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG, or WEBP image.');
  }
  const client = await supabaseReady;
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
  const objectName = `${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from('product-images').upload(objectName, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type
  });
  if (error) throw error;
  return client.storage.from('product-images').getPublicUrl(objectName).data.publicUrl;
}

async function addProduct(product) {
  if (!isAdmin()) throw new Error('Only the authorized administrator can manage products.');
  const cleaned = validateProduct(product);
  const newProduct = {
    id: product.id || slugify(cleaned.name),
    ...cleaned,
    image: product.image || 'images/placeholder.svg',
    description: product.description || '',
    variants: product.variants || { colors: null, sizes: null }
  };
  const client = await supabaseReady;
  const { data, error } = await client.from('products').insert(newProduct).select().single();
  if (error) throw error;
  products.push(mapProduct(data));
  window.dispatchEvent(new Event('productsUpdated'));
  return mapProduct(data);
}

async function updateProduct(id, changes) {
  if (!isAdmin()) throw new Error('Only the authorized administrator can manage products.');
  const existing = getProduct(id);
  if (!existing) throw new Error('Product not found.');
  const cleaned = validateProduct({ ...existing, ...changes });
  const updates = {
    ...cleaned,
    image: changes.image === undefined ? existing.image : changes.image,
    description: changes.description === undefined ? existing.description : changes.description,
    variants: changes.variants === undefined ? existing.variants : changes.variants
  };
  const client = await supabaseReady;
  const { data, error } = await client.from('products').update(updates).eq('id', id).select().single();
  if (error) throw error;
  const updated = mapProduct(data);
  products = products.map(product => product.id === id ? updated : product);
  window.dispatchEvent(new Event('productsUpdated'));
  return updated;
}

async function deleteProduct(id) {
  if (!isAdmin()) throw new Error('Only the authorized administrator can manage products.');
  const existing = getProduct(id);
  if (!existing) throw new Error('Product not found.');
  const client = await supabaseReady;
  const { error } = await client.from('products').delete().eq('id', id);
  if (error) throw error;
  products = products.filter(product => product.id !== id);
  window.dispatchEvent(new Event('productsUpdated'));
  return existing;
}

function downloadPublishedCatalog() {
  const catalog = {
    version: new Date().toISOString(),
    products: getProducts()
  };
  const contents = `window.STUDYBUDDY_PUBLISHED_CATALOG = ${JSON.stringify(catalog, null, 2)};\n`;
  const file = new Blob([contents], { type: 'application/javascript' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'products-public.js';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getLowStockProducts() {
  return products.filter(product => product.stock > 0 && product.stock <= LOW_STOCK_THRESHOLD);
}

function getOutOfStockProducts() {
  return products.filter(product => product.stock <= 0);
}

function getTotalStockValue() {
  return products.reduce((sum, product) => sum + product.price * product.stock, 0);
}
