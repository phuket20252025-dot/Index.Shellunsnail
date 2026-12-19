
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const ROOT = __dirname;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml"
};

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8"
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {

  // AI API
  if (req.method === "POST" && req.url === "/api/ai") {
    if (!GROQ_API_KEY) {
      return send(res, 500, {
        error: "ยังไม่ได้ตั้งค่า GROQ_API_KEY"
      });
    }

    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1000000) {
          return send(res, 413, { error: "ข้อมูลใหญ่เกินไป" });
        }
      }

      const data = JSON.parse(body);
      const model = String(data.model || "openai/gpt-oss-20b");
      const message = String(data.message || "");
      const code = String(data.code || "");

      if (!message.trim()) {
        return send(res, 400, {
          error: "กรุณาใส่คำสั่งให้ AI"
        });
      }

      if (!/^[a-zA-Z0-9._/-]{1,100}$/.test(model)) {
        return send(res, 400, { error: "ชื่อโมเดลไม่ถูกต้อง" });
      }

      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${GROQ_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "system",
                content: `
คุณคือ AI ผู้ช่วยเขียนโปรแกรม ShellunSnail Studio

กฎ:
1. ตอบภาษาไทยก่อนเสมอ
2. อธิบายให้เข้าใจง่าย
3. ถ้าผู้ใช้ขอแก้โค้ด ให้ส่งโค้ดฉบับเต็ม
4. รักษาส่วนของโค้ดเดิมที่ไม่เกี่ยวข้อง
5. รองรับ HTML, CSS, JavaScript และ ShellunSnail
6. อย่าสร้าง API ที่ไม่มีอยู่จริง
7. ถ้ายังไม่ได้ทดสอบ ห้ามบอกว่าทดสอบผ่านแล้ว
8. ถ้าสร้างโค้ด ให้ใส่โค้ดใน Markdown code block
`
              },
              {
                role: "user",
                content:
                  "คำสั่ง: " + message +
                  "\n\nโค้ดปัจจุบัน:\n" + code
              }
            ],
            max_completion_tokens: 8192
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        return send(res, response.status, {
          error: result.error?.message || "Groq API Error"
        });
      }

      const answer =
        result.choices?.[0]?.message?.content || "";

      return send(res, 200, {
        answer,
        model
      });

    } catch (error) {
      return send(res, 500, {
        error: error.message || "Server Error"
      });
    }
  }

  // หน้าเว็บไซต์
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    return res.end("Method Not Allowed");
  }

  let urlPath = decodeURIComponent(
    (req.url || "/").split("?")[0]
  );

  if (urlPath === "/") urlPath = "/index.html";

  const filePath = path.resolve(
    ROOT,
    "." + urlPath
  );

  if (!filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      return res.end("File Not Found");
    }

    res.writeHead(200, {
      "Content-Type":
        MIME[path.extname(filePath)] ||
        "application/octet-stream"
    });

    res.end(req.method === "HEAD" ? undefined : content);
  });

});

server.listen(PORT, "0.0.0.0", () => {
  console.log("ShellunSnail Server running on port " + PORT);
});
