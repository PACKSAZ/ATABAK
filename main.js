let editMode = false;
let selectedRow = null;
let editIndex = null;
let total = 0;

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').then(reg => {
      console.log('Service Worker registered.', reg);
    }).catch(err => {
      console.error('Service Worker registration failed:', err);
    });
  });
}

// تعریف تابع‌ها به‌صورت جهانی

function newPacking() {
  const tableBody = document.getElementById("tableBody");
  tableBody.innerHTML = "";
  initEmptyRows();
  total = 0;
  document.getElementById("totalVolume").textContent = "0";

  // پاک کردن مقدار فیلد عنوان لیست
  const listTitleInput = document.getElementById("listTitle");
  listTitleInput.value = "";

  // پاک کردن نمایش عنوان
  const titleDisplay = document.getElementById("titleDisplay");
  if (titleDisplay) titleDisplay.textContent = "";

  // ریست کردن فرم (تمام فیلدها)
  document.getElementById("packingForm").reset();

  // دوباره مطمئن شو که عنوان خالی هست بعد از reset
  listTitleInput.value = "";

  // پنهان کردن پیام حالت ویرایش
  document.getElementById("editMessage").style.display = "none";

  // حذف حالت انتخاب ردیف و حالت ویرایش
  disableEditMode();

  console.log("newPacking function called");
}



function loadPacking() {
  const title = prompt("عنوان پکینگ برای بارگذاری:");
  if (!title) return;
  const saved = localStorage.getItem("paksaz-" + title);
  if (!saved) return alert("پکینگی با این عنوان ذخیره نشده.");
  const data = JSON.parse(saved);
  const tableBody = document.getElementById("tableBody");
  document.getElementById("listTitle").value = data.title;
  tableBody.innerHTML = data.table;
  document.getElementById("totalVolume").textContent = data.total;
  total = +data.total;
}

function savePacking() {
  const title = document.getElementById("listTitle").value;
  if (!title.trim()) {
    alert("عنوان لیست را وارد کنید.");
    return;
  }
  const tableBody = document.getElementById("tableBody");
  const table = tableBody.innerHTML;
  const totalVal = document.getElementById("totalVolume").textContent;
  const data = { title, table, total: totalVal };
  localStorage.setItem("paksaz-" + title, JSON.stringify(data));
  alert("✅ ذخیره شد.");
}

// جایگزین دقیق تابع saveJPEG() در main.js
async function saveJPEG() {
  const table = document.querySelector("table");
  if (!table) {
    alert("جدولی برای ذخیره وجود ندارد.");
    return;
  }

  // فقط ردیف‌های پر (filled) رو می‌شمریم
  const rows = Array.from(table.querySelectorAll("tbody tr.filled"));
  if (!rows.length) {
    alert("جدولی برای ذخیره وجود ندارد.");
    return;
  }

  // اگر بیشتر از 10 ردیف بود -> خطای انتخابی
  if (rows.length > 10) {
    alert("جدول برای خروجی به صورت عکس بزرگ است,از گزینه ذخیره PDF استفاده کنید.");
    return;
  }

  // پیدا کردن یا ساختن renderSandbox (اگر در HTML وجود نداشته باشه)
  let sandbox = document.getElementById("renderSandbox");
  let createdSandbox = false;
  if (!sandbox) {
    sandbox = document.createElement("div");
    sandbox.id = "renderSandbox";
    sandbox.style.position = "fixed";
    sandbox.style.left = "-10000px";
    sandbox.style.top = "0";
    sandbox.style.width = "100%";
    document.body.appendChild(sandbox);
    createdSandbox = true;
  }

  try {
    // ساخت جدول موقت و قرار دادن در sandbox (تا html2canvas استایل‌ها را درست بخواند)
    const tempTable = document.createElement("table");
    tempTable.innerHTML = `
      <thead>${table.querySelector("thead").innerHTML}</thead>
      <tbody>${rows.map(r => r.outerHTML).join("")}</tbody>
    `;
    tempTable.style.fontSize = "12px";
    tempTable.style.borderCollapse = "collapse";
    tempTable.style.width = "100%";

    sandbox.innerHTML = "";
    sandbox.appendChild(tempTable);

    // رندر با کیفیت معقول و حجم کنترل‌شده
    const canvas = await html2canvas(tempTable, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });

    const link = document.createElement("a");
    link.download = "packing.jpeg";
    link.href = canvas.toDataURL("image/jpeg", 0.90); // کیفیت 0.9 => کیفیت خوب، حجم معقول

    // برای سازگاری موبایل: لینک را موقتاً به DOM اضافه و کلیک کنیم
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

  } catch (err) {
    console.error("خطا در ذخیره عکس:", err);
    alert("❌ خطا در ذخیره عکس — لطفاً دوباره تلاش کنید یا از گزینه PDF استفاده کنید.");
  } finally {
    // تمیزکاری: حذف محتوای sandbox و در صورت ساخته شدن ابتدا آن را پاک و حذف کن
    if (sandbox) sandbox.innerHTML = "";
    if (createdSandbox && sandbox.parentNode) sandbox.parentNode.removeChild(sandbox);
  }
}

// هر 10 ردیف یک صفحه PDF با عنوان و جمع کل
async function savePDF() {
  const table = document.querySelector("table");
  if (!table) {
    alert("جدولی برای ذخیره وجود ندارد.");
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert("کتابخانه jsPDF بارگذاری نشد. اتصال اینترنت را بررسی کنید.");
    return;
  }

  const rows = Array.from(table.querySelectorAll("tbody tr.filled"));
  if (!rows.length) {
    alert("جدولی برای ذخیره وجود ندارد.");
    return;
  }

  const title = document.getElementById("titleDisplay")?.textContent 
             || document.getElementById("listTitle")?.value 
             || "";

  // محاسبه جمع تعداد شاخه
  const totalCount = rows.reduce((sum, r) => {
    const val = parseFloat(r.cells[1]?.textContent || 0); // ستون تعداد
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  const totalVolume = document.getElementById("totalVolume").textContent;

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF("p", "mm", "a4");
  const rowsPerPage = 10;
  const sandbox = document.getElementById("renderSandbox");

  for (let i = 0; i < rows.length; i += rowsPerPage) {
    const chunk = rows.slice(i, i + rowsPerPage);

    // جدول موقت
    const tempTable = document.createElement("table");
    tempTable.innerHTML = `
      <thead>${table.querySelector("thead").innerHTML}</thead>
      <tbody>${chunk.map(r => r.outerHTML).join("")}</tbody>
    `;
    tempTable.style.fontSize = "12px";
    tempTable.style.borderCollapse = "collapse";
    tempTable.style.width = "100%";

    sandbox.innerHTML = "";
    sandbox.appendChild(tempTable);

    const canvas = await html2canvas(tempTable, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
    const imgData = canvas.toDataURL("image/png");

    if (i > 0) pdf.addPage();
    if (title) {
      pdf.setFontSize(14);
      pdf.text(title, 105, 15, { align: "center" });
    }
    pdf.addImage(imgData, "PNG", 10, 25, 190, 0);

    // فقط در آخرین صفحه جمع‌ها را اضافه کن
    if (i + rowsPerPage >= rows.length) {
      pdf.setFontSize(12);
      pdf.text(`جمع تعداد شاخه: ${totalCount}`, 14, 285);
      pdf.text(`جمع متراژ: ${totalVolume}`, 105, 285, { align: "center" });
    }
  }

  pdf.save("packing.pdf");
}

function enableEditMode() {
  editMode = true;
  document.getElementById("editMessage").style.display = "block";
  document.getElementById("deleteBtn").style.display = "none";
  document.getElementById("moveBtn").style.display = "none";
}

function disableEditMode() {
  editMode = false;
  if (selectedRow) {
    selectedRow.classList.remove("selected-row");
    selectedRow = null;
  }
  editIndex = null;
  document.getElementById("deleteBtn").style.display = "none";
  document.getElementById("moveBtn").style.display = "none";
  document.getElementById("packingForm").reset();
  document.getElementById("editMessage").style.display = "none";
}

function moveRowToPosition() {
  const tableBody = document.getElementById("tableBody");
  if (!editMode || editIndex === null) {
    alert("لطفاً ابتدا حالت ویرایش را فعال کرده و یک ردیف را انتخاب کنید.");
    return;
  }
  const targetPosition = prompt("شماره ردیف مقصد را وارد کنید (1 تا " + tableBody.children.length + "):");
  const targetIndex = parseInt(targetPosition) - 1;
  if (isNaN(targetIndex) || targetIndex < 0 || targetIndex >= tableBody.children.length) {
    alert("شماره ردیف نامعتبر است.");
    return;
  }
  const row = tableBody.children[editIndex];
  tableBody.insertBefore(row, tableBody.children[targetIndex]);
  editIndex = null;
  if (selectedRow) {
    selectedRow.classList.remove("selected-row");
    selectedRow = null;
  }
  document.getElementById("deleteBtn").style.display = "none";
  document.getElementById("moveBtn").style.display = "none";
  document.getElementById("packingForm").reset();
  disableEditMode();
}

function deleteRow() {
  const tableBody = document.getElementById("tableBody");
  if (editIndex !== null) {
    if (selectedRow) {
      selectedRow.classList.remove("selected-row");
      selectedRow = null;
    }
    tableBody.children[editIndex].remove();
    editIndex = null;
    document.getElementById("packingForm").reset();
    document.getElementById("deleteBtn").style.display = "none";
    document.getElementById("moveBtn").style.display = "none";
    disableEditMode();
    while (tableBody.children.length < 10) {
      const emptyTr = document.createElement("tr");
      emptyTr.innerHTML = "<td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td>";
      tableBody.appendChild(emptyTr);
    }
  }
}

function initEmptyRows() {
  const tableBody = document.getElementById("tableBody");
  tableBody.innerHTML = "";
  for (let i = 0; i < 10; i++) {
    const tr = document.createElement("tr");
    tr.innerHTML = "<td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td>";
    tableBody.appendChild(tr);
  }
}

function enlargeFontTemporarily() {
  const output = document.getElementById("outputArea");
  if (output) output.classList.add("export-large-font");
}

function restoreFont() {
  const output = document.getElementById("outputArea");
  if (output) output.classList.remove("export-large-font");
}

function appendRow(volume, count, length, width, height, isBundle = false) {
  const tableBody = document.getElementById("tableBody");
  const tr = document.createElement("tr");
  tr.classList.add("filled");

  // شمارش فقط ردیف‌هایی که بندل ترکیبی نیستند
  const filledRows = [...tableBody.querySelectorAll("tr.filled")];
  const nonBundleCount = filledRows.filter(r => {
    const lastCell = r.cells[r.cells.length - 1];
    return lastCell && lastCell.textContent !== '"';
  }).length;

  const rowNumber = isBundle ? '"' : nonBundleCount + 1;

  tr.innerHTML = `<td>${volume}</td><td>${count}</td><td>${length}</td><td>${width}</td><td>${height}</td><td>${rowNumber}</td>`;

  tr.onclick = () => {
    if (editMode) {
      if (selectedRow) selectedRow.classList.remove("selected-row");
      selectedRow = tr;
      tr.classList.add("selected-row");
      document.getElementById("height").value = height;
      document.getElementById("width").value = width;
      document.getElementById("length").value = length;
      document.getElementById("count").value = count;
      document.getElementById("isBundle").checked = rowNumber === '"';
      editIndex = [...tableBody.children].indexOf(tr);
      document.getElementById("deleteBtn").style.display = "inline-block";
      document.getElementById("moveBtn").style.display = "inline-block";
    }
  };

  const emptyRowIndex = [...tableBody.children].findIndex(tr => {
    const firstCell = tr.cells[0];
    return firstCell && (firstCell.textContent.trim() === "" || firstCell.textContent.trim() === "\u00A0");
  });

  if (emptyRowIndex !== -1) {
    tableBody.replaceChild(tr, tableBody.children[emptyRowIndex]);
  } else {
    tableBody.appendChild(tr);
  }

  while (tableBody.children.length < 10) {
    const emptyTr = document.createElement("tr");
    emptyTr.innerHTML = "<td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td>";
    tableBody.appendChild(emptyTr);
  }
}
function addWatermark() {
  const watermark = document.createElement("div");
  watermark.id = "watermark";
  watermark.textContent = "پــک ســاز";
  watermark.style.position = "absolute";
  watermark.style.top = "65%";
  watermark.style.left = "50%";
  watermark.style.transform = "translate(-50%, -50%) rotate(-30deg)";
  watermark.style.fontSize = "80px";
  watermark.style.fontFamily = "Vazirmatn-ExtraBold";
  watermark.style.color = "rgba(30,78,47,0.05)";
  watermark.style.pointerEvents = "none";
  watermark.style.zIndex = "0";
  document.getElementById("outputArea").appendChild(watermark);
}

function removeWatermark() {
  const wm = document.getElementById("watermark");
  if (wm) wm.remove();
}

document.addEventListener("DOMContentLoaded", () => {
  const tableBody = document.getElementById("tableBody");
  if (!tableBody) {
    console.error("tableBody element not found!");
    return;
  }

  const menuIcon = document.querySelector(".menu-icon");
  if (menuIcon) {
    menuIcon.addEventListener("click", toggleMenu);
  } else {
    console.error("menu-icon element not found!");
  }

  function toggleMenu() {
    const menu = document.getElementById("sideMenu");
    if (menu) menu.classList.toggle("show");
    else console.error("sideMenu element not found!");
  }

  function closeMenuOnOutsideClick(e) {
    const menu = document.getElementById("sideMenu");
    const icon = document.querySelector(".menu-icon");
    if (menu && icon && !menu.contains(e.target) && !icon.contains(e.target) && menu.classList.contains("show")) {
      menu.classList.remove("show");
    }
  }

  window.addEventListener("click", closeMenuOnOutsideClick);
  window.addEventListener("touchstart", closeMenuOnOutsideClick);

  document.getElementById("setTitleBtn").addEventListener("click", () => {
    const title = document.getElementById("listTitle").value.trim();
    if (!title) {
      alert("لطفاً عنوان لیست را وارد کنید.");
      return;
    }
    let titleDisplay = document.getElementById("titleDisplay");
    if (!titleDisplay) {
      titleDisplay = document.createElement("div");
      titleDisplay.id = "titleDisplay";
      titleDisplay.style.textAlign = "center";
      titleDisplay.style.fontWeight = "bold";
      titleDisplay.style.fontSize = "18px";
      titleDisplay.style.marginBottom = "10px";
      document.getElementById("outputArea").prepend(titleDisplay);
    }
    titleDisplay.textContent = title;
  });

  document.getElementById("packingForm").onsubmit = function(e) {
    e.preventDefault();
    const h = +document.getElementById("height").value;
    const w = +document.getElementById("width").value;
    const l = +document.getElementById("length").value;
    const c = +document.getElementById("count").value;
    const isBundle = document.getElementById("isBundle").checked;

    if (isNaN(h) || isNaN(w) || isNaN(l) || isNaN(c) || h <= 0 || w <= 0 || l <= 0 || c <= 0) {
      alert("مقادیر معتبر وارد کنید.");
      return;
    }

   const v = ((h * w * l * c) / 10000).toFixed(3);
total += +v;
document.getElementById("totalVolume").textContent = total.toFixed(3);


    if (editIndex !== null) {
      tableBody.children[editIndex].remove();
      editIndex = null;
    }

    appendRow(v, c, l, w, h, isBundle);
    this.reset();
    document.getElementById("deleteBtn").style.display = "none";
    document.getElementById("moveBtn").style.display = "none";
    disableEditMode();
  };

  initEmptyRows(); // فراخوانی اولیه
});
