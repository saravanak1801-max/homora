
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 4000;
const DB_DIR = path.join(__dirname, "data");

const USERS_FILE = path.join(DB_DIR, "users.json");
const ORDERS_FILE = path.join(DB_DIR, "orders.json");
const NEWSLETTER_FILE = path.join(DB_DIR, "newsletter.json");
const INR_RATE = 83.5;
const FREE_SHIPPING_THRESHOLD = 500;
const DELIVERY_CHARGE = 45;
const PRODUCTS = {
  "sunday-sofa": { name: "Sunday Sofa", price: 1890 },
  "kora-lounge-chair": { name: "Kora Lounge Chair", price: 680 },
  "solis-bed-frame": { name: "Solis Platform Bed", price: 1450 },
  "nori-nightstand": { name: "Nori Nightstand", price: 340 },
  "maren-dining-table": { name: "Maren Dining Table", price: 1620 },
  "tala-dining-chair": { name: "Tala Dining Chair", price: 295 },
  "linden-sideboard": { name: "Linden Sideboard", price: 1180 },
  "arlo-bookshelf": { name: "Arlo Open Shelf", price: 760 }
};

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "[]");
if (!fs.existsSync(ORDERS_FILE)) fs.writeFileSync(ORDERS_FILE, "[]");
if (!fs.existsSync(NEWSLETTER_FILE)) fs.writeFileSync(NEWSLETTER_FILE, "[]");

let sessions = new Map();

function readDB(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function saveDB(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    let tooLarge = false;
    req.on("data", chunk => {
      if (tooLarge) return;
      if (body.length + chunk.length > 1000000) {
        tooLarge = true;
        body = "";
      } else {
        body += chunk;
      }
    });
    req.on("end", () => {
      if (tooLarge) {
        const error = new Error("Request too large");
        error.status = 413;
        reject(error);
        return;
      }
      let parsed;
      try {
        parsed = JSON.parse(body || "{}");
      } catch {
        const error = new Error("Invalid JSON");
        error.status = 400;
        reject(error);
        return;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        const error = new Error("Request body must be a JSON object");
        error.status = 400;
        reject(error);
        return;
      }
      resolve(parsed);
    });
    req.on("error", reject);
  });
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, salt, savedHash) {
  const result = crypto.scryptSync(password, salt, 64);
  const saved = Buffer.from(savedHash, "hex");
  return saved.length === result.length &&
    crypto.timingSafeEqual(result, saved);
}

function isValidDateOfBirth(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    date < today;
}

function normalizePhone(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  return digits;
}

function getUser(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const userId = sessions.get(token);
  if (!userId) return null;
  return readDB(USERS_FILE).find(user => user.id === userId) || null;
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const STATIC_FILES = new Set(["/index.html", "/styles.css", "/script.js"]);

function serveStatic(res, reqPath) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  if (!STATIC_FILES.has(safePath)) {
    return false;
  }
  const resolved = path.join(__dirname, safePath.slice(1));
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    return false;
  }
  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": contentType });
  fs.createReadStream(resolved).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    return send(res, 204, { success: true });
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost:" + PORT}`);

  try {
    if (req.method === "GET" && !url.pathname.startsWith("/api/")) {
      if (serveStatic(res, url.pathname)) {
        return;
      }
    }
    // SERVER STATUS
    if (req.method === "GET" && url.pathname === "/api/status") {
      return send(res, 200, {
        success: true,
        message: "Homora backend is running",
        currency: "INR"
      });
    }

    if (req.method === "POST" && url.pathname === "/api/newsletter") {
      const { email } = await readBody(req);
      const normalizedEmail = String(email || "").trim().toLowerCase();
      if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return send(res, 400, { success: false, message: "Enter a valid email address." });
      }

      const subscribers = readDB(NEWSLETTER_FILE);
      if (!subscribers.some(subscriber => subscriber.email === normalizedEmail)) {
        subscribers.push({ email: normalizedEmail, subscribedAt: new Date().toISOString() });
        saveDB(NEWSLETTER_FILE, subscribers);
      }

      return send(res, 200, {
        success: true,
        message: "Thanks for subscribing. We'll be in touch."
      });
    }

    // CREATE ACCOUNT
    if (req.method === "POST" && url.pathname === "/api/register") {
      const registrationData = await readBody(req);
const {
  name, email, password,
  phone, dateOfBirth, gender,
  address, city, state
} = registrationData;

      const normalizedName = String(name || "").trim();
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const normalizedPhone = normalizePhone(phone);
      if (!normalizedName || normalizedName.length > 100 ||
          normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
          typeof password !== "string" || password.length < 8 || password.length > 128 ||
          typeof phone !== "string" || !phone.trim() || !/^[0-9+() -]{7,20}$/.test(phone) ||
          normalizedPhone.length < 7 || normalizedPhone.length > 15 ||
          !isValidDateOfBirth(dateOfBirth) ||
          !["Female", "Male", "Non-binary", "Prefer not to say"].includes(gender) ||
          typeof address !== "string" || !address.trim() || address.length > 200 ||
          typeof city !== "string" || !city.trim() || city.length > 100 ||
          typeof state !== "string" || !state.trim() || state.length > 100) {
        return send(res, 400, { success: false, message: "Enter valid account details and a password of 8 to 128 characters." });
      }

      const users = readDB(USERS_FILE);

      if (users.some(u => u.email === normalizedEmail)) {
        return send(res, 409, { success: false, message: "Email already registered" });
      }

      if (users.some(u => u.phone && normalizePhone(u.phone) === normalizedPhone)) {
        return send(res, 409, {
          success: false,
          message: "Mobile number already registered. Use a different mobile number."
        });
      }

      const passwordData = hashPassword(password);
      const user = {
        id: crypto.randomUUID(),
        name: normalizedName,
        email: normalizedEmail,
        phone: phone.trim(),
        dateOfBirth,
        gender,
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        passwordSalt: passwordData.salt,
        passwordHash: passwordData.hash,
        createdAt: new Date().toISOString()
      };

      users.push(user);
      saveDB(USERS_FILE, users);
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, user.id);

      return send(res, 201, {
        success: true,
        message: "Account created successfully",
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          dateOfBirth: user.dateOfBirth,
          gender: user.gender,
          address: user.address,
          city: user.city,
          state: user.state
        }
      });
    }

    // LOGIN
    if (req.method === "POST" && url.pathname === "/api/login") {
      const { email, password } = await readBody(req);
      const normalizedEmail = String(email || "").trim().toLowerCase();

      const user = readDB(USERS_FILE).find(u => u.email === normalizedEmail);

      if (!user || typeof password !== "string" ||
          !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
        return send(res, 401, { success: false, message: "Invalid email or password" });
      }

      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, user.id);

      return send(res, 200, {
        success: true,
        message: "Login successful",
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || "",
          dateOfBirth: user.dateOfBirth || "",
          gender: user.gender || "",
          address: user.address || "",
          city: user.city || "",
          state: user.state || ""
        }
      });
    }

    // USER PROFILE
    if (req.method === "GET" && url.pathname === "/api/me") {
      const user = getUser(req);
      if (!user) return send(res, 401, { success: false, message: "Please login" });

      return send(res, 200, {
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || "",
          dateOfBirth: user.dateOfBirth || "",
          gender: user.gender || "",
          address: user.address || "",
          city: user.city || "",
          state: user.state || ""
        }
      });
    }

    // CREATE ORDER RECORD
    if (req.method === "POST" && url.pathname === "/api/orders") {
      const user = getUser(req);
      if (!user) return send(res, 401, { success: false, message: "Please login first" });

      const request = await readBody(req);
      const {
        items, name, email, phone, country, address,
        address2, city, state, postal, payment
      } = request;

      const customerFields = [name, email, phone, country, address, city, state, postal];
      if (customerFields.some(value => typeof value !== "string" || !value.trim()) ||
          name.length > 100 || email.length > 254 || phone.length > 20 ||
          country.length > 100 || address.length > 200 ||
          (typeof address2 === "string" && address2.length > 200) ||
          city.length > 100 || state.length > 100 || postal.length > 20 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
          !/^[0-9+() -]{7,20}$/.test(phone) ||
          String(payment) !== "Cash on delivery") {
        return send(res, 400, { success: false, message: "Complete the delivery details and choose cash on delivery." });
      }

      if (!Array.isArray(items) || items.length < 1 || items.length > Object.keys(PRODUCTS).length) {
        return send(res, 400, { success: false, message: "Your bag has no valid products." });
      }

      const seenProducts = new Set();
      const orderItems = [];
      for (const item of items) {
        const product = item && PRODUCTS[item.id];
        if (!product || seenProducts.has(item.id) ||
            !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
          return send(res, 400, { success: false, message: "Your bag contains an invalid product or quantity." });
        }
        seenProducts.add(item.id);
        const unitPriceInr = Number((product.price * INR_RATE).toFixed(2));
        orderItems.push({
          id: item.id,
          name: product.name,
          quantity: item.quantity,
          unitPriceInr
        });
      }

      const subtotalBase = orderItems.reduce(
        (sum, item) => sum + PRODUCTS[item.id].price * item.quantity,
        0
      );
      const subtotalInr = Number(
        orderItems.reduce((sum, item) => sum + item.unitPriceInr * item.quantity, 0).toFixed(2)
      );
      const deliveryInr = subtotalBase >= FREE_SHIPPING_THRESHOLD ? 0 : DELIVERY_CHARGE * INR_RATE;

      const orders = readDB(ORDERS_FILE);
      const order = {
        id: "HOM-" + crypto.randomBytes(5).toString("hex").toUpperCase(),
        userId: user.id,
        items: orderItems,
        customer: {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          country: country.trim(),
          address: address.trim(),
          address2: typeof address2 === "string" ? address2.trim() : "",
          city: city.trim(),
          state: state.trim(),
          postal: postal.trim()
        },
        payment: "Cash on delivery",
        subtotalInr,
        deliveryInr,
        totalInr: Number((subtotalInr + deliveryInr).toFixed(2)),
        status: "Order request received",
        createdAt: new Date().toISOString()
      };

      orders.push(order);
      saveDB(ORDERS_FILE, orders);

      return send(res, 201, {
        success: true,
        message: "Order request saved",
        order
      });
    }

    // MY ORDER HISTORY
    if (req.method === "GET" && url.pathname === "/api/orders") {
      const user = getUser(req);
      if (!user) return send(res, 401, { success: false, message: "Please login first" });

      const orders = readDB(ORDERS_FILE).filter(o => o.userId === user.id);

      return send(res, 200, { success: true, orders });
    }

    // LOGOUT
    if (req.method === "POST" && url.pathname === "/api/logout") {
      const header = req.headers.authorization || "";
      const token = header.startsWith("Bearer ") ? header.slice(7) : "";
      sessions.delete(token);
      return send(res, 200, { success: true, message: "Logged out" });
    }

    return send(res, 404, { success: false, message: "API route not found" });

  } catch (error) {
    console.error(error);
    const status = Number.isInteger(error.status) ? error.status : 500;
    const message = status < 500 ? error.message : "Server error";
    return send(res, status, { success: false, message });
  }
});

server.listen(PORT, () => {
  console.log("--------------------------------");
  console.log(" HOMORA BACKEND RUNNING");
  console.log(` http://localhost:${PORT}`);
  console.log(` http://localhost:${PORT}/api/status`);
  console.log("--------------------------------");
});
