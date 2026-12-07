const API_URL = '/api/tickets';
const LOGIN_URL = '/api/login';

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
    const savedUser = localStorage.getItem('helpdesk_user');
    if (savedUser) {
        try {
            currentUser = JSON.parse(savedUser);
        } catch (e) {
            localStorage.removeItem('helpdesk_user');
        }
    }
    renderAuthUI();
});

// Login
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errorEl = document.getElementById('loginError');

    errorEl.classList.add('hidden');

    try {
        const response = await fetch(LOGIN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (response.ok) {
            currentUser = data;
            localStorage.setItem('helpdesk_user', JSON.stringify(currentUser));
            document.getElementById('loginForm').reset();
            renderAuthUI();
        } else {
            errorEl.textContent = data.error || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';
            errorEl.classList.remove('hidden');
        }
    } catch (error) {
        console.error('Login error:', error);
        errorEl.textContent = 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้';
        errorEl.classList.remove('hidden');
    }
});

// Logout
document.getElementById('logoutBtn').addEventListener('click', () => {
    currentUser = null;
    localStorage.removeItem('helpdesk_user');
    renderAuthUI();
});

function renderAuthUI() {
    const loginSection = document.getElementById('loginSection');
    const appSection = document.getElementById('appSection');
    const userBar = document.getElementById('userBar');
    const ticketFormSection = document.getElementById('ticketFormSection');
    const actionColHeader = document.getElementById('actionColHeader');
    const tableHeading = document.getElementById('tableHeading');

    if (!currentUser) {
        loginSection.classList.remove('hidden');
        appSection.classList.add('hidden');
        userBar.classList.add('hidden');
        return;
    }

    loginSection.classList.add('hidden');
    appSection.classList.remove('hidden');
    userBar.classList.remove('hidden');

    document.getElementById('displayUsername').textContent = currentUser.username;
    const badge = document.getElementById('displayRoleBadge');
    badge.textContent = currentUser.role.toUpperCase();
    badge.className = `role-badge role-${currentUser.role}`;

    if (currentUser.role === 'admin') {
        ticketFormSection.classList.add('hidden');
        actionColHeader.classList.remove('hidden');
        tableHeading.textContent = '🛠️ คิวคำร้องแจ้งซ่อมทั้งหมด (เปลี่ยนสถานะ / ลบรายการ)';
    } else {
        ticketFormSection.classList.remove('hidden');
        actionColHeader.classList.add('hidden');
        tableHeading.textContent = '📋 รายการคำร้องและติดตามสถานะ (ดูอย่างเดียว)';
    }

    loadTickets();
}

// Action 1: สร้างคำร้อง (POST)
document.getElementById('ticketForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const newTicket = {
        title: document.getElementById('title').value,
        category: document.getElementById('category').value,
        description: document.getElementById('description').value,
        priority: document.getElementById('priority')?.value || 'Medium'
    };

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newTicket)
        });

        if (response.ok) {
            document.getElementById('ticketForm').reset();
            loadTickets();
        } else {
            alert('ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง');
        }
    } catch (error) {
        console.error('Error creating ticket:', error);
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อกับ Server');
    }
});

// Action 2: โหลดรายการคำร้อง (GET)
async function loadTickets() {
    const tableBody = document.getElementById('ticketTableBody');
    if (!tableBody || !currentUser) return;

    const isAdmin = currentUser.role === 'admin';
    const colSpan = isAdmin ? 7 : 6;

    tableBody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align: center;">กำลังโหลดข้อมูล...</td></tr>`;

    try {
        const response = await fetch(API_URL);
        const tickets = await response.json();

        if (!Array.isArray(tickets) || tickets.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align: center;">ยังไม่มีรายการแจ้งซ่อม</td></tr>`;
            return;
        }

        tableBody.innerHTML = tickets.map(ticket => `
            <tr>
                <td>#${ticket.id}</td>
                <td>
                    <strong>${escapeHtml(ticket.title || '')}</strong><br>
                    <small style="color: #666;">${escapeHtml(ticket.description || '-')}</small>
                </td>
                <td>${escapeHtml(ticket.category || '')}</td>
                <td>${escapeHtml(ticket.priority || 'Medium')}</td>
                <td class="timestamp-cell">${formatThaiDateTime(ticket.created_at)}</td>
                <td>
                    <span style="padding: 4px 10px; border-radius: 6px; font-size: 0.85em; font-weight: 500; background-color: ${getStatusColor(ticket.status)};">
                        ${escapeHtml(ticket.status || 'Pending')}
                    </span>
                </td>
                ${isAdmin ? `
                <td>
                    <div class="action-group">
                        <select onchange="updateTicketStatus(${ticket.id}, this.value)">
                            <option value="Pending" ${ticket.status === 'Pending' ? 'selected' : ''}>Pending</option>
                            <option value="In Progress" ${ticket.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                            <option value="Resolved" ${ticket.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
                        </select>
                        <button type="button" class="btn-delete" onclick="deleteTicket(${ticket.id})" title="ลบคำร้องนี้">ลบ</button>
                    </div>
                </td>
                ` : ''}
            </tr>
        `).join('');

    } catch (error) {
        console.error('Error loading tickets:', error);
        tableBody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align: center; color: #ef4444; font-weight: 500;">เชื่อมต่อ Server ไม่สำเร็จ</td></tr>`;
    }
}

// Action 3: อัปเดตสถานะคำร้อง (PATCH)
async function updateTicketStatus(id, newStatus) {
    if (!currentUser || currentUser.role !== 'admin') {
        alert('คุณไม่มีสิทธิ์เปลี่ยนสถานะคำร้อง');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/${id}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'x-user-role': currentUser.role
            },
            body: JSON.stringify({ status: newStatus })
        });

        if (response.ok) {
            loadTickets();
        } else {
            const err = await response.json().catch(() => ({}));
            alert(err.error || 'อัปเดตสถานะไม่สำเร็จ');
        }
    } catch (error) {
        console.error('Error updating status:', error);
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    }
}

// Action 4: ลบคำร้อง (DELETE - เฉพาะ Admin)
async function deleteTicket(id) {
    if (!currentUser || currentUser.role !== 'admin') {
        alert('คุณไม่มีสิทธิ์ลบคำร้อง');
        return;
    }

    if (!confirm(`ยืนยันการลบคำร้อง #${id} ออกจากระบบใช่หรือไม่?`)) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/${id}`, {
            method: 'DELETE',
            headers: {
                'x-user-role': currentUser.role
            }
        });

        if (response.ok) {
            loadTickets();
        } else {
            const err = await response.json().catch(() => ({}));
            alert(err.error || 'ลบคำร้องไม่สำเร็จ');
        }
    } catch (error) {
        console.error('Error deleting ticket:', error);
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    }
}

// แปลงวันที่และเวลาจาก PostgreSQL เป็นรูปแบบอ่านง่าย (เช่น 07 ธ.ค. 2569 12:05)
function formatThaiDateTime(isoString) {
    if (!isoString) return '-';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }) + ' น.';
}

function getStatusColor(status) {
    if (!status) return '#e2e3e5';
    const s = status.toString().trim();
    if (s === 'Resolved') return '#d1fae5';
    if (s === 'In Progress') return '#dbeafe';
    return '#f1f5f9';
}

function escapeHtml(str) {
    if (!str) return '';
    return str.toString()
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}