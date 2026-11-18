FROM nginx:alpine

# 🟢 บันทึกก๊อปปี้ไฟล์เว็บทั้งหมดลงโฟลเดอร์ (ต้องมี / ปิดท้ายเสมอ)
COPY . /usr/share/nginx/html/

# 🟢 ก๊อปปี้คอนฟิก NGINX Proxy ไปทับ default.conf ของ NGINX
COPY default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]