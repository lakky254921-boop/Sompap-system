const API_URL = '/api/tickets';
const LOGIN_URL = '/api/login';

let currentUser = null;
let allTicketsCache = [];
let selectedAdminUser = null;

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
            selectedAdminUser = null;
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
    selectedAdminUser = null;
    allTicketsCache = [];
    localStorage.removeItem('helpdesk_user');
    renderAuthUI();
});

// ปุ่มกลับไปหน้ารวม User ของ Admin
document.getElementById('backToUsersBtn').addEventListener('click', () => {
    selectedAdminUser = null;
    renderAdminView();
});

function renderAuthUI() {
    const loginSection = document.getElementById('loginSection');
    const appSection = document.getElementById('appSection');
    const userBar = document.getElementById('userBar');
    const ticketFormSection = document.getElementById('ticketFormSection');
    const adminUserCardsSection = document.getElementById('adminUserCardsSection');
    const ticketTableSection = document.getElementById('ticketTableSection');
    const actionColHeader = document.getElementById('actionColHeader');
    const tableHeading = document.getElementById('tableHeading');
    const backToUsersBtn = document.getElementById('backToUsersBtn');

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
    } else {
        adminUserCardsSection.classList.add('hidden');
        ticketFormSection.classList.remove('hidden');
        ticketTableSection.classList.remove('hidden');
        actionColHeader.classList.add('hidden');
        backToUsersBtn.classList.add('hidden');
        tableHeading.textContent = `📋 รายการคำร้องแจ้งซ่อมของคุณ (${currentUser.username})`;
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
        priority: document.getElementById('priority')?.value || 'Medium',
        created_by: currentUser ? currentUser.username : 'user1'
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

// Action 2: โหลดรายการคำร้องทั้งหมด (GET)
async function loadTickets() {
    if (!currentUser) return;

    try {
        const response = await fetch(API_URL);
        const tickets = await response.json();
        allTicketsCache = Array.isArray(tickets) ? tickets : [];

        if (currentUser.role === 'admin') {
            renderAdminView();
        } else {
            const myTickets = allTicketsCache.filter(
                t => (t.created_by || 'user1') === currentUser.username
            );
            renderTicketTable(myTickets, false);
        }
    } catch (error) {
        console.error('Error loading tickets:', error);
        const tableBody = document.getElementById('ticketTableBody');
        const colSpan = currentUser.role === 'admin' ? 7 : 6;
        if (tableBody) {
            tableBody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align: center; color: #ef4444; font-weight: 500;">เชื่อมต่อ Server ไม่สำเร็จ</td></tr>`;
        }
    }
}

function renderAdminView() {
    const adminUserCardsSection = document.getElementById('adminUserCardsSection');
    const ticketTableSection = document.getElementById('ticketTableSection');
    const tableHeading = document.getElementById('tableHeading');
    const backToUsersBtn = document.getElementById('backToUsersBtn');

    if (!selectedAdminUser) {
        adminUserCardsSection.classList.remove('hidden');
        ticketTableSection.classList.add('hidden');
        renderUserCardsGrid();
    } else {
        adminUserCardsSection.classList.add('hidden');
        ticketTableSection.classList.remove('hidden');
        backToUsersBtn.classList.remove('hidden');
        tableHeading.textContent = `🛠️ รายการแจ้งซ่อมของ: ${selectedAdminUser}`;

        const userTickets = allTicketsCache.filter(
            t => (t.created_by || 'user1') === selectedAdminUser
        );
        renderTicketTable(userTickets, true);
    }
}

function renderUserCardsGrid() {
    const grid = document.getElementById('userCardsGrid');
    if (!grid) return;

    const userSet = new Set(['user1', 'user2']);
    allTicketsCache.forEach(t => {
        if (t.created_by) userSet.add(t.created_by);
    });

    const users = Array.from(userSet);

    grid.innerHTML = users.map(username => {
        const userTickets = allTicketsCache.filter(
            t => (t.created_by || 'user1') === username
        );
        const total = userTickets.length;
        const pendingCount = userTickets.filter(t => t.status === 'Pending').length;
        const progressCount = userTickets.filter(t => t.status === 'In Progress').length;
        const resolvedCount = userTickets.filter(t => t.status === 'Resolved').length;

        return `
            <div class="user-folder-card" onclick="openUserTickets('${escapeHtml(username)}')">
                <div class="folder-top">
                    <div class="folder-avatar">👤</div>
                    <div class="folder-title">
                        <h3>${escapeHtml(username)}</h3>
                        <span>ผู้ใช้งานทั่วไป (User)</span>
                    </div>
                    <div class="folder-total-badge">${total} รายการ</div>
                </div>
                <div class="folder-stats">
                    <span class="stat-pill stat-pending">รอดำเนินการ: ${pendingCount}</span>
                    <span class="stat-pill stat-progress">กำลังซ่อม: ${progressCount}</span>
                    <span class="stat-pill stat-resolved">เสร็จสิ้น: ${resolvedCount}</span>
                </div>
                <div class="folder-action">
                    คลิกเพื่อดูปัญหาที่แจ้งเข้ามา →
                </div>
            </div>
        `;
    }).join('');
}

function openUserTickets(username) {
    selectedAdminUser = username;
    renderAdminView();
}

// วาดข้อมูลลงตาราง โดยเรียงลำดับแสดงผล #1, #2, #3... ตามรายการที่มีจริง
function renderTicketTable(tickets, isAdmin) {
    const tableBody = document.getElementById('ticketTableBody');
    if (!tableBody) return;

    const colSpan = isAdmin ? 7 : 6;

    if (!Array.isArray(tickets) || tickets.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align: center; color: #64748b;">ยังไม่มีรายการแจ้งซ่อมของผู้ใช้งานนี้</td></tr>`;
        return;
    }

    // เรียงจากรายการแรกที่แจ้งไปล่าสุด เพื่อให้ #1 คือรายการแรก และ #2, #3 เรียงต่อลงมา
    const orderedTickets = [...tickets].sort((a, b) => a.id - b.id);

    tableBody.innerHTML = orderedTickets.map((ticket, index) => `
        <tr>
            <td>#${index + 1}</td>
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
                    <button type="button" class="btn-delete" onclick="deleteTicket(${ticket.id}, ${index + 1})" title="ลบคำร้องนี้">ลบ</button>
                </div>
            </td>
            ` : ''}
        </tr>
    `).join('');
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
async function deleteTicket(id, displayNo) {
    if (!currentUser || currentUser.role !== 'admin') {
        alert('คุณไม่มีสิทธิ์ลบคำร้อง');
        return;
    }

    if (!confirm(`ยืนยันการลบคำร้อง #${displayNo || id} ออกจากระบบใช่หรือไม่?`)) {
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