const ALLOWED_ORIGIN = "https://sudcharee-max.github.io";
const GAS_URL = "https://script.google.com/macros/s/AKfycbwot9o7ZB28ZoJmn7Ku4bUA8aDiMuIRDBRtjaeI5ZzvFWQdKakMHttzociIYhTl1GE6iA/exec";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    if (origin && origin !== ALLOWED_ORIGIN) return json({ success: false, message: "Origin not allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const path = new URL(request.url).pathname;

    try {
      if (path === "/health" && request.method === "GET") {
        return json({ success: true, service: "LinkSpace API", status: "online" }, 200, cors);
      }

      if (path === "/api/login" && request.method === "POST") {
        const body = await request.json();
        if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD || !env.SESSION_SECRET || !env.GAS_API_SECRET) {
          return json({ success: false, message: "ระบบยังตั้งค่า Secret ไม่ครบ" }, 503, cors);
        }
        if (!constantTimeEqual(String(body.username || ""), env.ADMIN_USERNAME) ||
            !constantTimeEqual(String(body.password || ""), env.ADMIN_PASSWORD)) {
          return json({ success: false, message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }, 401, cors);
        }
        const now = Math.floor(Date.now() / 1000);
        const payload = base64UrlEncode(JSON.stringify({
          sub: env.ADMIN_USERNAME, role: "admin", iat: now, exp: now + 28800
        }));
        const token = payload + "." + await sign(payload, env.SESSION_SECRET);
        return json({
          success: true, token, expiresIn: 28800,
          user: { username: env.ADMIN_USERNAME, role: "admin" }
        }, 200, cors);
      }

      if (path === "/api/me" && request.method === "GET") {
        const session = await authenticate(request, env);
        if (!session) return json({ success: false, message: "กรุณาเข้าสู่ระบบใหม่" }, 401, cors);
        return json({
          success: true, user: { username: session.sub, role: session.role },
          expiresAt: session.exp
        }, 200, cors);
      }

      if (path === "/api/data" && request.method === "GET") {
        const result = await callAppsScript("getAppData", {}, env);
        return json(result, result.success === false ? 502 : 200, cors);
      }

      if (path === "/api/action" && request.method === "POST") {
        const session = await authenticate(request, env);
        if (!session || session.role !== "admin") {
          return json({ success: false, message: "ต้องเข้าสู่ระบบ Admin ก่อนดำเนินการ" }, 401, cors);
        }
        const body = await request.json();
        const allowed = new Set(["saveLink", "deleteLink", "saveCategory", "deleteCategory"]);
        if (!allowed.has(body.action)) return json({ success: false, message: "ไม่อนุญาตคำสั่งนี้" }, 400, cors);
        const result = await callAppsScript(body.action, body.data || {}, env);
        return json(result, result.success ? 200 : 400, cors);
      }

      return json({ success: false, message: "Not found" }, 404, cors);
    } catch (error) {
      return json({ success: false, message: String(error && error.message || error).slice(0, 240) }, 500, cors);
    }
  }
};

async function callAppsScript(action, data, env) {
  if (!env.GAS_API_SECRET) throw new Error("ยังไม่ได้ตั้งค่า GAS_API_SECRET");
  const response = await fetch(GAS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: env.GAS_API_SECRET, action, data })
  });
  const raw = await response.text();
  let result;
  try { result = JSON.parse(raw); }
  catch { throw new Error("Apps Script ตอบกลับไม่ใช่ JSON — ตรวจสอบการ Deploy และสิทธิ์การเข้าถึง"); }
  if (!response.ok) throw new Error("Apps Script HTTP " + response.status);
  if (result.success === false && result.message === "Unauthorized") {
    throw new Error("รหัสลับระหว่าง Worker กับ Apps Script ไม่ตรงกัน");
  }
  return result;
}

async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const parts = token.split(".");
  if (parts.length !== 2 || !env.SESSION_SECRET) return null;
  if (!constantTimeEqual(parts[1], await sign(parts[0], env.SESSION_SECRET))) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(parts[0]));
    if (payload.role !== "admin" || payload.sub !== env.ADMIN_USERNAME ||
        payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return base64UrlBytes(new Uint8Array(signature));
}
function base64UrlEncode(value) { return base64UrlBytes(new TextEncoder().encode(value)); }
function base64UrlBytes(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}
function base64UrlDecode(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
function json(value, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}