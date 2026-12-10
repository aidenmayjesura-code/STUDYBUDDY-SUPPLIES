// StudyBuddy Supplies - browser-local product catalog.

const PRODUCTS_STORAGE_KEY = 'studyBuddy_products';
const LOW_STOCK_THRESHOLD = 10;

const CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'writing', name: 'Writing' },
  { id: 'paper', name: 'Paper' },
  { id: 'art', name: 'Art' },
  { id: 'tools', name: 'Tools' },
  { id: 'bags', name: 'Bags' }
];

const DEFAULT_PRODUCTS = [
  { id: 'notebook', name: 'Notebook', price: 35, stock: 50, category: 'paper', image: 'images/products/notebook.jpg', description: 'A cute lined notebook perfect for taking down class notes and doodles.', variants: { colors: ['Pink', 'Blue', 'Purple', 'Green', 'Yellow'], sizes: [{ label: 'Small (80 pages)', price: 35 }, { label: 'Large (120 pages)', price: 50 }] } },
  { id: 'ballpen', name: 'Ballpen', price: 12, stock: 100, category: 'writing', image: 'images/products/ballpen.jpg', description: 'Smooth-writing ballpen for everyday school use.', variants: { colors: null, sizes: [{ label: 'Single', price: 12 }, { label: 'Pack of 5', price: 50 }] } },
  { id: 'pencil', name: 'Pencil', price: 10, stock: 120, category: 'writing', image: 'images/products/pencil.jpg', description: 'Classic wooden pencil with eraser, ideal for sketching and writing.', variants: { colors: null, sizes: [{ label: 'Single', price: 10 }, { label: 'Pack of 12', price: 100 }] } },
  { id: 'eraser', name: 'Eraser', price: 8, stock: 80, category: 'writing', image: 'images/products/eraser.jpg', description: 'Soft eraser that cleanly removes pencil marks without smudging.', variants: { colors: null, sizes: [{ label: 'Single', price: 8 }, { label: 'Pack of 5', price: 35 }] } },
  { id: 'ruler', name: 'Ruler', price: 15, stock: 60, category: 'tools', image: 'images/products/ruler.jpg', description: 'Clear plastic ruler for drawing straight lines and measuring.', variants: { colors: null, sizes: [{ label: 'Single', price: 15 }, { label: 'Pack of 3', price: 40 }] } },
  { id: 'crayons', name: 'Crayons', price: 45, stock: 40, category: 'art', image: 'images/products/crayons.jpg', description: 'Vibrant wax crayons for coloring and art projects.', variants: { colors: null, sizes: [{ label: 'Box of 24', price: 45 }, { label: 'Pack of 2 boxes', price: 85 }] } },
  { id: 'colored-pencils', name: 'Colored Pencils', price: 60, stock: 40, category: 'art', image: 'images/products/colored-pencils.jpg', description: 'Richly pigmented colored pencils for drawing and shading.', variants: { colors: null, sizes: [{ label: 'Box of 12', price: 60 }, { label: 'Pack of 2 boxes', price: 110 }] } },
  { id: 'school-bag', name: 'School Bag', price: 350, stock: 20, category: 'bags', image: 'images/products/school-bag.jpg', description: 'Spacious and cute school bag to carry all your supplies.', variants: { colors: ['Pink', 'Purple', 'Mint Green', 'Black'], sizes: [{ label: 'Small', price: 350 }, { label: 'Large', price: 450 }] } },
  { id: 'pencil-case', name: 'Pencil Case', price: 80, stock: 30, category: 'bags', image: 'images/products/pencil-case.jpg', description: 'Compact pencil case to keep pens and pencils organized.', variants: { colors: null, sizes: [{ label: 'Single', price: 80 }, { label: 'Pack of 2', price: 150 }] } },
  { id: 'bond-paper', name: 'Bond Paper Pack', price: 120, stock: 25, category: 'paper', image: 'images/products/bond-paper.jpg', description: 'Premium bond paper pack for printing and school assignments.', variants: { colors: null, sizes: [{ label: 'A4, 500 sheets', price: 120 }, { label: 'Long, 500 sheets', price: 150 }] } },
  { id: 'scissors', name: 'Scissors', price: 25, stock: 35, category: 'tools', image: 'images/products/scissors.jpg', description: 'Safety scissors with a cute design for arts and crafts.', variants: { colors: null, sizes: [{ label: 'Single', price: 25 }, { label: 'Pack of 2', price: 45 }] } },
  { id: 'glue', name: 'Glue', price: 20, stock: 45, category: 'art', image: 'images/products/glue.jpg', description: 'Washable school glue for paper crafts and projects.', variants: { colors: null, sizes: [{ label: 'Single', price: 20 }, { label: 'Pack of 3', price: 50 }] } }
];

let products = [];

function loadProducts() {
  const stored = localStorage.getItem(PRODUCTS_STORAGE_KEY);
  if (stored === null) {
    products = DEFAULT_PRODUCTS.map(product => ({ ...product }));
  } else {
    let parsed;
    try {
      parsed = JSON.parse(stored);
    } catch (error) {
      throw new Error('Saved product data could not be read and was not changed.');
    }
    if (!Array.isArray(parsed) || !parsed.every(product =>
      product && typeof product.id === 'string' && typeof product.name === 'string'
    )) {
      throw new Error('Saved product data is invalid and was not changed.');
    }
    products = parsed.map(product => ({
      ...product,
      price: Number(product.price),
      stock: Number(product.stock),
      variants: product.variants || { colors: null, sizes: null }
    }));
  }
  window.dispatchEvent(new Event('productsUpdated'));
  return products;
}

function saveProducts(nextProducts) {
  localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(nextProducts));
  products = nextProducts;
  window.dispatchEvent(new Event('productsUpdated'));
}

const productsReady = Promise.resolve().then(loadProducts);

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

function addProduct(product) {
  if (!isAdmin()) throw new Error('Only an administrator can manage products.');
  const cleaned = validateProduct(product);
  const id = product.id || slugify(cleaned.name);
  if (getProduct(id)) throw new Error('A product with this name already exists.');
  const newProduct = {
    id,
    ...cleaned,
    image: product.image || 'images/placeholder.svg',
    description: product.description || '',
    variants: product.variants || { colors: null, sizes: null }
  };
  saveProducts([...products, newProduct]);
  return newProduct;
}

function updateProduct(id, changes) {
  if (!isAdmin()) throw new Error('Only an administrator can manage products.');
  const existing = getProduct(id);
  if (!existing) throw new Error('Product not found.');
  const updated = { ...existing, ...changes };
  const cleaned = validateProduct(updated);
  const nextProduct = { ...updated, ...cleaned };
  saveProducts(products.map(product => product.id === id ? nextProduct : product));
  return nextProduct;
}

function deleteProduct(id) {
  if (!isAdmin()) throw new Error('Only an administrator can manage products.');
  const existing = getProduct(id);
  if (!existing) throw new Error('Product not found.');
  saveProducts(products.filter(product => product.id !== id));
  return existing;
}

function adjustStockBulk(changes) {
  const adjustments = new Map();
  for (const change of changes) {
    const delta = Number(change.delta);
    if (!Number.isInteger(delta)) throw new Error('Stock changes must be whole numbers.');
    adjustments.set(change.id, (adjustments.get(change.id) || 0) + delta);
  }

  const nextProducts = products.map(product => {
    const delta = adjustments.get(product.id) || 0;
    const stock = product.stock + delta;
    if (stock < 0) throw new Error(`Not enough stock for ${product.name}.`);
    return delta ? { ...product, stock } : product;
  });

  for (const id of adjustments.keys()) {
    if (!getProduct(id)) throw new Error('Product not found.');
  }
  saveProducts(nextProducts);
}

function reduceStock(productId, qty) {
  const amount = Math.floor(Number(qty));
  const product = getProduct(productId);
  if (!product || !Number.isFinite(amount) || amount < 0 || product.stock < amount) return false;
  adjustStockBulk([{ id: productId, delta: -amount }]);
  return true;
}

function restoreStock(productId, qty) {
  const amount = Math.floor(Number(qty));
  if (!getProduct(productId) || !Number.isFinite(amount) || amount < 0) return false;
  adjustStockBulk([{ id: productId, delta: amount }]);
  return true;
}

function uploadProductImage(file) {
  if (!file || file.size > 2 * 1024 * 1024) {
    return Promise.reject(new Error('Image must be no larger than 2 MB.'));
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return Promise.reject(new Error('Choose a JPG, PNG, or WEBP image.'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image.'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

function downloadProductBackup() {
  const contents = JSON.stringify(getProducts(), null, 2);
  const file = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'studybuddy-products.json';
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
