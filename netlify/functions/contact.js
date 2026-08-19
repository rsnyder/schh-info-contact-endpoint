const nodemailer = require("nodemailer");

const THANKS_URL = "https://schh.info/thanks/";
const ERROR_URL = "https://schh.info/contact-error/";

function parseFormBody(body) {
  const params = new URLSearchParams(body || "");
  return {
    name: (params.get("name") || "").trim(),
    email: (params.get("email") || "").trim(),
    message: (params.get("message") || "").trim(),
    // Honeypot field. Deliberately NOT named "company"/"organization" — browsers
    // autofill those from a saved address profile, which silently discarded
    // legitimate submissions.
    honeypot: (params.get("schh_hp") || "").trim()
  };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function redirect(location, statusCode = 303) {
  return {
    statusCode,
    headers: {
      Location: location,
      "Cache-Control": "no-store"
    },
    body: ""
  };
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: { Allow: "POST" },
      body: "Method Not Allowed"
    };
  }

  const { name, email, message, honeypot } = parseFormBody(event.body);

  // Honeypot: if filled, pretend success but do not send.
  if (honeypot) {
    console.warn("Honeypot triggered; discarding submission.");
    return redirect(THANKS_URL);
  }

  if (!name || !email || !message || !isValidEmail(email)) {
    return redirect(ERROR_URL);
  }

  const { ZEPTO_SMTP_USER, ZEPTO_SMTP_PASS, CONTACT_TO, CONTACT_FROM } = process.env;

  if (!ZEPTO_SMTP_USER || !ZEPTO_SMTP_PASS || !CONTACT_TO || !CONTACT_FROM) {
    const missing = ["ZEPTO_SMTP_USER", "ZEPTO_SMTP_PASS", "CONTACT_TO", "CONTACT_FROM"]
      .filter((name) => !process.env[name]);
    console.error("Missing required environment variables:", missing.join(", "));
    return redirect(ERROR_URL);
  }

  const transporter = nodemailer.createTransport({
    // Zoho Mail organization (custom domain) SMTP. Personal accounts use
    // smtp.zoho.com; ZeptoMail would be smtp.zeptomail.com.
    host: process.env.SMTP_HOST || "smtppro.zoho.com",
    port: 465,
    secure: true,
    auth: {
      user: ZEPTO_SMTP_USER,
      pass: ZEPTO_SMTP_PASS
    }
  });

  try {
    await transporter.sendMail({
      from: `SCHH Community Guide Website <${CONTACT_FROM}>`,
      to: CONTACT_TO,
      replyTo: email,
      subject: `Website contact from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`
    });

    return redirect(THANKS_URL);
  } catch (error) {
    console.error("Mail send failed:", error);
    return redirect(ERROR_URL);
  }
};
