const storeKey = "schoolAccountsDataV1";

const initialData = {
  settings: { schoolName: "My School" },
  students: [],
  fees: [],
  uniforms: [],
  books: [],
  expenses: []
};

let data = loadData();

const $ = (id) => document.getElementById(id);
const money = (value) => `Rs ${Number(value || 0).toLocaleString()}`;
const today = () => new Date().toISOString().slice(0, 10);
const uid = () => crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());

function loadData() {
  const saved = localStorage.getItem(storeKey);
  return saved ? JSON.parse(saved) : structuredClone(initialData);
}

function saveData() {
  localStorage.setItem(storeKey, JSON.stringify(data));
}

function setTodayDefaults() {
  ["admissionDate", "paymentDate", "expenseDate"].forEach((id) => {
    const el = $(id);
    if (el && !el.value) el.value = today();
  });
  document.querySelectorAll('input[name="date"]').forEach((el) => {
    if (!el.value) el.value = today();
  });
  if (!$("feeMonth").value) $("feeMonth").value = new Date().toISOString().slice(0, 7);
}

function showView(viewId) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.remove("active"));
  $(viewId).classList.add("active");
  document.querySelector(`[data-view="${viewId}"]`).classList.add("active");
  $("pageTitle").textContent = document.querySelector(`[data-view="${viewId}"]`).textContent;
  renderAll();
}

function totals() {
  const feeIncome = data.fees.reduce((sum, fee) => sum + Number(fee.total || 0), 0);
  const uniformProfit = data.uniforms.reduce((sum, sale) => sum + saleProfit(sale), 0);
  const bookProfit = data.books.reduce((sum, sale) => sum + saleProfit(sale), 0);
  const expenses = data.expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const pendingFees = data.students
    .filter((student) => student.feeStatus === "Unpaid")
    .reduce((sum, student) => sum + Number(student.monthlyFee || 0), 0);

  return {
    students: data.students.length,
    feeIncome,
    pendingFees,
    totalIncome: feeIncome + uniformProfit + bookProfit,
    expenses,
    netProfit: feeIncome + uniformProfit + bookProfit - expenses,
    uniformProfit,
    bookProfit
  };
}

function saleProfit(sale) {
  return (Number(sale.price) - Number(sale.cost)) * Number(sale.qty);
}

function renderDashboard() {
  const t = totals();
  const cards = [
    ["Total Students", t.students],
    ["Monthly Fee Collection", money(t.feeIncome)],
    ["Pending Fees", money(t.pendingFees)],
    ["Total Income", money(t.totalIncome)],
    ["Total Expenses", money(t.expenses)],
    ["Net Profit", money(t.netProfit)],
    ["Uniform Profit", money(t.uniformProfit)],
    ["Books Profit", money(t.bookProfit)]
  ];

  $("summaryCards").innerHTML = cards.map(([label, value]) => `
    <article class="card"><span>${label}</span><strong>${value}</strong></article>
  `).join("");

  drawBarChart("financeChart", ["Fees", "Sales Profit", "Expenses", "Net Profit"], [
    t.feeIncome,
    t.uniformProfit + t.bookProfit,
    t.expenses,
    t.netProfit
  ], ["#2563eb", "#15803d", "#dc2626", "#b45309"]);

  drawBarChart("salesChart", ["Uniforms", "Books"], [
    t.uniformProfit,
    t.bookProfit
  ], ["#0f766e", "#7c3aed"]);
}

function drawBarChart(canvasId, labels, values, colors) {
  const canvas = $(canvasId);
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const max = Math.max(1, ...values.map((value) => Math.abs(value)));
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "#dfe6f2";
  ctx.beginPath();
  ctx.moveTo(36, height - 42);
  ctx.lineTo(width - 16, height - 42);
  ctx.stroke();

  const barWidth = (width - 80) / labels.length - 18;
  labels.forEach((label, index) => {
    const value = values[index];
    const barHeight = Math.max(4, Math.abs(value) / max * (height - 90));
    const x = 48 + index * (barWidth + 18);
    const y = value >= 0 ? height - 42 - barHeight : height - 42;
    ctx.fillStyle = colors[index];
    ctx.fillRect(x, y, barWidth, barHeight);
    ctx.fillStyle = "#172033";
    ctx.font = "13px Arial";
    ctx.fillText(label, x, height - 18);
    ctx.fillStyle = "#657086";
    ctx.fillText(String(value), x, Math.max(18, y - 8));
  });
}

function renderStudents() {
  const search = $("studentSearch").value.toLowerCase();
  const rows = data.students
    .filter((student) => [student.name, student.father, student.className, student.roll].join(" ").toLowerCase().includes(search))
    .map((student) => `
      <tr>
        <td>${student.name}</td>
        <td>${student.father}</td>
        <td>${student.className}</td>
        <td>${student.roll}</td>
        <td class="money">${money(student.monthlyFee)}</td>
        <td class="${student.feeStatus === "Paid" ? "paid" : "unpaid"}">${student.feeStatus}</td>
        <td class="mini-actions">
          <button class="secondary" onclick="editStudent('${student.id}')">Edit</button>
          <button class="danger" onclick="deleteItem('students','${student.id}')">Delete</button>
        </td>
      </tr>
    `).join("");
  $("studentsTable").innerHTML = rows || emptyRow(7);
}

function renderFeeOptions() {
  $("feeStudent").innerHTML = `<option value="">Select Student</option>` + data.students.map((student) => (
    `<option value="${student.id}">${student.name} - ${student.className}</option>`
  )).join("");
}

function renderFees() {
  renderFeeOptions();
  $("feesTable").innerHTML = data.fees.map((fee) => `
    <tr>
      <td>${fee.studentName}</td><td>${fee.month}</td><td>${money(fee.amount)}</td>
      <td>${money(fee.lateFee)}</td><td class="money">${money(fee.total)}</td><td>${fee.date}</td>
    </tr>
  `).join("") || emptyRow(6);

  const unpaid = data.students.filter((student) => student.feeStatus === "Unpaid");
  if (!$("receipt").dataset.hasReceipt) {
    $("receipt").innerHTML = unpaid.length
      ? `<strong>Unpaid Students</strong><br>${unpaid.map((s) => `${s.name} (${s.className}) - ${money(s.monthlyFee)}`).join("<br>")}`
      : "No unpaid students right now.";
  }
}

function renderSales(type) {
  const tableId = type === "uniforms" ? "uniformsTable" : "booksTable";
  $(tableId).innerHTML = data[type].map((sale) => `
    <tr>
      <td>${sale.name}</td><td>${money(sale.cost)}</td><td>${money(sale.price)}</td>
      <td>${sale.qty}</td><td class="money">${money(saleProfit(sale))}</td><td>${sale.date}</td>
      <td><button class="danger" onclick="deleteItem('${type}','${sale.id}')">Delete</button></td>
    </tr>
  `).join("") || emptyRow(7);
}

function renderExpenses() {
  $("expensesTable").innerHTML = data.expenses.map((expense) => `
    <tr>
      <td>${expense.title}</td><td>${expense.category}</td><td class="money">${money(expense.amount)}</td><td>${expense.date}</td>
      <td><button class="danger" onclick="deleteItem('expenses','${expense.id}')">Delete</button></td>
    </tr>
  `).join("") || emptyRow(5);
}

function renderReports() {
  const t = totals();
  const reports = [
    ["Student Fee Report", `${data.students.filter((s) => s.feeStatus === "Paid").length} paid, ${data.students.filter((s) => s.feeStatus === "Unpaid").length} unpaid`],
    ["Sales Report", `Uniform: ${money(t.uniformProfit)} | Books: ${money(t.bookProfit)}`],
    ["Expense Report", `${data.expenses.length} expenses, total ${money(t.expenses)}`],
    ["Profit / Loss Report", `Net profit: ${money(t.netProfit)}`]
  ];
  $("reportSummary").innerHTML = reports.map(([title, detail]) => `
    <article class="report-card"><h3>${title}</h3><p>${detail}</p></article>
  `).join("");
}

function renderSettings() {
  $("schoolNameInput").value = data.settings.schoolName;
  $("schoolNameLabel").textContent = data.settings.schoolName;
}

function renderAll() {
  renderSettings();
  renderDashboard();
  renderStudents();
  renderFees();
  renderSales("uniforms");
  renderSales("books");
  renderExpenses();
  renderReports();
}

function emptyRow(cols) {
  return `<tr><td colspan="${cols}">No records yet.</td></tr>`;
}

$("studentForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("studentId").value || uid();
  const student = {
    id,
    name: $("studentName").value.trim(),
    father: $("fatherName").value.trim(),
    className: $("studentClass").value.trim(),
    roll: $("rollNumber").value.trim(),
    admissionDate: $("admissionDate").value,
    monthlyFee: Number($("monthlyFee").value),
    feeStatus: $("feeStatus").value
  };
  const index = data.students.findIndex((item) => item.id === id);
  if (index >= 0) data.students[index] = student;
  else data.students.push(student);
  event.target.reset();
  $("studentId").value = "";
  setTodayDefaults();
  saveData();
  renderAll();
});

function editStudent(id) {
  const student = data.students.find((item) => item.id === id);
  if (!student) return;
  $("studentId").value = student.id;
  $("studentName").value = student.name;
  $("fatherName").value = student.father;
  $("studentClass").value = student.className;
  $("rollNumber").value = student.roll;
  $("admissionDate").value = student.admissionDate;
  $("monthlyFee").value = student.monthlyFee;
  $("feeStatus").value = student.feeStatus;
  showView("students");
}

$("feeForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const student = data.students.find((item) => item.id === $("feeStudent").value);
  if (!student) return;
  const amount = Number($("paidAmount").value);
  const lateFee = Number($("lateFee").value || 0);
  const fee = {
    id: uid(),
    studentId: student.id,
    studentName: student.name,
    father: student.father,
    className: student.className,
    roll: student.roll,
    month: $("feeMonth").value,
    amount,
    lateFee,
    total: amount + lateFee,
    date: $("paymentDate").value
  };
  data.fees.push(fee);
  student.feeStatus = "Paid";
  makeReceipt(fee);
  event.target.reset();
  setTodayDefaults();
  saveData();
  renderAll();
});

function makeReceipt(fee) {
  $("receipt").dataset.hasReceipt = "1";
  $("receipt").innerHTML = `
    <strong>${data.settings.schoolName}</strong><br>
    Fee Receipt<br><br>
    Student: <strong>${fee.studentName}</strong><br>
    Father: ${fee.father}<br>
    Class: ${fee.className}<br>
    Roll Number: ${fee.roll}<br>
    Fee Month: ${fee.month}<br>
    Fee Amount: ${money(fee.amount)}<br>
    Late Fee: ${money(fee.lateFee)}<br>
    Total Paid: <strong>${money(fee.total)}</strong><br>
    Payment Date: ${fee.date}
  `;
}

document.querySelectorAll(".sale-form").forEach((form) => {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const type = form.dataset.type;
    const formData = new FormData(form);
    data[type].push({
      id: uid(),
      name: formData.get("name").trim(),
      cost: Number(formData.get("cost")),
      price: Number(formData.get("price")),
      qty: Number(formData.get("qty")),
      date: formData.get("date")
    });
    form.reset();
    setTodayDefaults();
    saveData();
    renderAll();
  });
});

$("expenseForm").addEventListener("submit", (event) => {
  event.preventDefault();
  data.expenses.push({
    id: uid(),
    title: $("expenseTitle").value.trim(),
    category: $("expenseCategory").value,
    amount: Number($("expenseAmount").value),
    date: $("expenseDate").value
  });
  event.target.reset();
  setTodayDefaults();
  saveData();
  renderAll();
});

function deleteItem(type, id) {
  if (!confirm("Delete this record?")) return;
  data[type] = data[type].filter((item) => item.id !== id);
  saveData();
  renderAll();
}

function exportCsv(type) {
  let rows = [];
  if (type === "students") rows = data.students;
  if (type === "fees") rows = data.fees;
  if (type === "expenses") rows = data.expenses;
  if (type === "sales") rows = [
    ...data.uniforms.map((sale) => ({ category: "Uniform", ...sale, profit: saleProfit(sale) })),
    ...data.books.map((sale) => ({ category: "Books", ...sale, profit: saleProfit(sale) }))
  ];
  if (!rows.length) return alert("No data to export.");
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => `"${String(row[header] ?? "").replaceAll('"', '""')}"`).join(","))
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${type}-report.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

$("settingsForm").addEventListener("submit", (event) => {
  event.preventDefault();
  data.settings.schoolName = $("schoolNameInput").value.trim() || "My School";
  saveData();
  renderAll();
});

$("clearData").addEventListener("click", () => {
  if (!confirm("Clear all saved school data?")) return;
  data = structuredClone(initialData);
  saveData();
  renderAll();
});

$("studentSearch").addEventListener("input", renderStudents);
$("printReceipt").addEventListener("click", () => window.print());
document.querySelectorAll(".nav-btn").forEach((btn) => btn.addEventListener("click", () => showView(btn.dataset.view)));
document.querySelectorAll("[data-export]").forEach((btn) => btn.addEventListener("click", () => exportCsv(btn.dataset.export)));

setTodayDefaults();
renderAll();
