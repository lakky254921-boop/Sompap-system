# IT Helpdesk Ticket System (DGT01 3130)

ระบบรับเรื่องและติดตามการแจ้งซ่อมอุปกรณ์ไอที แบบ 3-Tier บน Kubernetes (NGINX + Node.js Express + PostgreSQL)

## โครงสร้างโปรเจกต์
- `Frontend/` — หน้าเว็บ UI (`index.html`, `app.js`, `styles.css`), คอนฟิก NGINX Reverse Proxy (`default.conf`) และ `Dockerfile`
- `Backend/` — REST API (`server.js`), `package.json` และ `Dockerfile`
- `K8s/` — ไฟล์ YAML สำหรับ Kubernetes (`secret`, `configmap`, `db-pvc`, `deployment`, `service`)

## บัญชีทดสอบ (Demo Accounts)
- **ผู้ใช้งานทั่วไป (User):** `user1` / `user123` หรือ `user2` / `user123`
- **เจ้าหน้าที่ IT (Admin):** `admin` / `admin123`

## การ Build และนำเข้า Image (Docker Desktop / kind)
```powershell
docker build --no-cache -t backend-app:v5 ./Backend
docker build --no-cache -t frontend-app:v11 ./Frontend

docker save backend-app:v5 -o backend-v5.tar
docker save frontend-app:v11 -o frontend-v11.tar
foreach ($node in @("desktop-worker", "desktop-worker2", "desktop-worker3")) {
    docker cp backend-v5.tar "${node}:/backend-v5.tar"
    docker exec $node ctr --namespace=k8s.io images import /backend-v5.tar
    docker exec $node rm /backend-v5.tar

    docker cp frontend-v11.tar "${node}:/frontend-v11.tar"
    docker exec $node ctr --namespace=k8s.io images import /frontend-v11.tar
    docker exec $node rm /frontend-v11.tar
}
Remove-Item backend-v5.tar, frontend-v11.tar

```

## การ Deploy และเปิดใช้งานระบบ
```powershell
kubectl apply -f K8s/
kubectl get pods
kubectl port-forward svc/frontend-service 30080:80
```
เปิดเบราว์เซอร์ที่ `http://localhost:30080`

## การทดสอบ Health Checks, Self-Healing & Resource Limits
```powershell
kubectl exec deployment/backend-deployment -- wget -qO- http://localhost:3000/healthz
kubectl exec deployment/backend-deployment -- wget -qO- http://localhost:3000/readyz
kubectl delete pod -l app=backend
kubectl get pods
kubectl describe deployment backend-deployment | Select-String -Pattern "Limits|Requests|memory|cpu"
```

## สรุปฟังก์ชันทั้งหมด (20 / 20)
1. สร้างใบคำร้องแจ้งซ่อม (Create Ticket)
2. ติดตามสถานะงานซ่อม (Track Ticket Status)
3. จัดการคิวคำร้องทั้งหมดแยกตามผู้แจ้ง (View All Tickets Queue)
4. อัปเดตสถานะการซ่อม (Update Repair Status)
5. ตรวจสอบข้อมูลและป้องกัน XSS
6. สถาปัตยกรรม 3-Tier & NGINX Reverse Proxy
7. ความปลอดภัยข้อมูลลับและเครือข่าย (Secret, ConfigMap & Isolation)
8. จัดเก็บข้อมูลถาวรผ่าน PVC (Data Persistence)
9. ระบบเข้าสู่ระบบและออกจากระบบ (Login / Logout)
10. แบ่งสิทธิ์ตามบทบาท (Role-Based Access: User vs Admin)
11. ตรวจสอบสิทธิ์ฝั่ง Backend (API Role Guard: `x-user-role`, `x-user-name`)
12. ยกเลิกคำร้องสถานะ `Pending` (Cancel Pending Ticket)
13. บันทึกหมายเหตุการซ่อม (Resolution Note)
14. ลบรายการคำร้องที่ซ้ำซ้อน (Delete Ticket)
15. การ์ดสรุปภาพรวมสถานะด้านบน (Status Summary Cards)
16. ตัวกรองรายการซ่อมตามสถานะและหมวดหมู่ (Filter)
17. ช่องค้นหาคำร้องจาก `#ID` หรือคำสำคัญ (Search)
18. แสดงวัน-เวลาที่แจ้งซ่อมรูปแบบไทย (Timestamp Display)
19. ทดสอบ Health Checks (`/healthz`, `/readyz`) และ Self-Healing
20. ตรวจสอบ Resource Limits และคู่มือ `README.md`