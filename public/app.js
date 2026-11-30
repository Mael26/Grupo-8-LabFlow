const state = {
  expressStartMs: Date.now(),
  activeQrCode: null,
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast ${isError ? 'error' : 'ok'}`;
  window.setTimeout(() => {
    toast.className = 'toast hidden';
  }, 4500);
}

function badgeClassForEquipment(status) {
  if (status === 'DISPONIBLE') return 'badge badge-ok';
  if (status === 'PRESTADO') return 'badge badge-warn';
  return 'badge badge-danger';
}

function badgeClassForTraffic(light) {
  if (light === 'AL_DIA') return 'badge badge-ok';
  if (light === 'PROXIMO_A_VENCER') return 'badge badge-warn';
  if (light === 'VENCIDO') return 'badge badge-danger';
  return 'badge badge-neutral';
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Error en la operación.');
  }
  return data;
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabName}`);
  });
  if (tabName === 'express') {
    state.expressStartMs = Date.now();
  }
}

function openQrModal(equipment) {
  state.activeQrCode = equipment.code;
  document.getElementById('qrTitle').textContent = `QR ${equipment.code} — ${equipment.name}`;
  document.getElementById('qrImage').src = `/api/equipment/${encodeURIComponent(equipment.code)}/qr`;
  document.getElementById('qrUseBtn').disabled = equipment.status !== 'DISPONIBLE';
  document.getElementById('qrDialog').showModal();
}

function openReturnModal(loan) {
  document.getElementById('returnLoanId').value = loan.id;
  document.getElementById('returnTitle').textContent = `Devolver ${loan.equipmentCode} (${loan.borrowerName})`;
  document.getElementById('returnCondition').value = 'OPTIMO';
  document.getElementById('returnNotes').value = '';
  document.getElementById('returnDialog').showModal();
}

async function loadCatalog() {
  const q = document.getElementById('searchInput').value;
  const status = document.getElementById('statusFilter').value;
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (status) params.set('status', status);

  const data = await apiRequest(`/api/equipment?${params.toString()}`);
  const grid = document.getElementById('equipmentGrid');
  grid.replaceChildren();

  if (data.items.length === 0) {
    grid.appendChild(el('p', 'meta-line', 'No se encontraron equipos con el filtro actual.'));
    return;
  }

  for (const item of data.items) {
    const card = el('article', 'eq-card');
    const head = el('div', 'eq-head');
    head.append(el('span', 'code-tag', item.code), el('span', badgeClassForEquipment(item.status), item.status));

    const actions = el('div', 'card-actions');
    const loanBtn = el('button', 'btn btn-primary', 'Préstamo Express');
    loanBtn.type = 'button';
    loanBtn.disabled = item.status !== 'DISPONIBLE';
    loanBtn.addEventListener('click', () => {
      document.getElementById('equipmentCode').value = item.code;
      switchTab('express');
      document.getElementById('borrowerCode').focus();
    });

    const qrBtn = el('button', 'btn btn-secondary', 'Ver QR');
    qrBtn.type = 'button';
    qrBtn.addEventListener('click', () => openQrModal(item));

    actions.append(loanBtn, qrBtn);
    card.append(
      head,
      el('h3', 'eq-title', item.name),
      el('p', 'meta-line', `Categoría: ${item.category} · Ubicación: ${item.location}`),
      el('p', 'meta-line', `Condición física: ${item.condition}`),
      actions,
    );
    grid.appendChild(card);
  }
}

async function loadLoans() {
  const data = await apiRequest('/api/loans');
  const activeBox = document.getElementById('activeLoansList');
  const closedBox = document.getElementById('closedLoansList');
  activeBox.replaceChildren();
  closedBox.replaceChildren();

  const active = data.items.filter((l) => !l.returnedAt);
  const closed = data.items.filter((l) => Boolean(l.returnedAt));

  if (active.length === 0) {
    activeBox.appendChild(el('p', 'meta-line', 'No hay préstamos activos en este momento.'));
  }

  for (const loan of active) {
    const card = el('article', 'loan-card');
    const head = el('div', 'loan-head');
    head.append(
      el('span', 'code-tag', `${loan.id} · ${loan.equipmentCode} (${loan.equipmentName})`),
      el('span', badgeClassForTraffic(loan.trafficLight), loan.trafficLight),
    );
    const btn = el('button', 'btn btn-primary', 'Registrar Devolución');
    btn.type = 'button';
    btn.addEventListener('click', () => openReturnModal(loan));
    const actions = el('div', 'card-actions');
    actions.appendChild(btn);

    card.append(
      head,
      el('p', 'meta-line', `Estudiante: ${loan.borrowerName} (${loan.borrowerCode}) · Registro en ${loan.checkoutSeconds ?? '—'} s${loan.isDemoSeed ? ' · DEMO' : ''}`),
      el('p', 'meta-line', `Vence: ${new Date(loan.dueAt).toLocaleString('es-CO')} · Entrega: ${loan.checkoutCondition}`),
      actions,
    );
    activeBox.appendChild(card);
  }

  if (closed.length === 0) {
    closedBox.appendChild(el('p', 'meta-line', 'Aún no hay devoluciones registradas.'));
  }

  for (const loan of closed.slice(0, 10)) {
    const card = el('article', 'loan-card');
    const head = el('div', 'loan-head');
    head.append(
      el('span', 'code-tag', `${loan.id} · ${loan.equipmentCode}`),
      el('span', loan.returnedOnTime ? 'badge badge-ok' : 'badge badge-warn', loan.returnedOnTime ? 'A TIEMPO' : 'CON RETRASO'),
    );
    card.append(
      head,
      el('p', 'meta-line', `Estudiante: ${loan.borrowerName} (${loan.borrowerCode})`),
      el('p', 'meta-line', `Condición retorno: ${loan.returnCondition} · Nota: ${loan.returnNotes || 'Sin novedades'}`),
    );
    closedBox.appendChild(card);
  }
}

async function loadDashboardAndHealth() {
  const [dash, health] = await Promise.all([apiRequest('/api/dashboard'), apiRequest('/health')]);

  document.getElementById('kpiAvailable').textContent = String(dash.equipment.available);
  document.getElementById('kpiTotal').textContent = `de ${dash.equipment.total} equipos (${dash.equipment.maintenance} mant.)`;
  document.getElementById('kpiActive').textContent = String(dash.trafficLight.activeTotal);
  document.getElementById('kpiTrafficBreakdown').textContent =
    `Al día: ${dash.trafficLight.onTrack} · Próx: ${dash.trafficLight.dueSoon} · Venc: ${dash.trafficLight.overdue}`;
  document.getElementById('kpiOverdue').textContent = String(dash.trafficLight.overdue);
  const vm = dash.valueMetrics;
  const avgText = vm.observedAvgCheckoutSeconds === null ? 'Sin datos' : `${vm.observedAvgCheckoutSeconds} s`;
  document.getElementById('kpiAvgSeconds').textContent = avgText;

  const badge = document.getElementById('healthBadge');
  badge.textContent = `/health: ${health.status.toUpperCase()} · v${health.version} · uptime ${health.uptimeSeconds}s`;
  badge.className = `health-pill ${health.status === 'ok' ? 'ok' : ''}`;

  document.getElementById('healthJson').textContent = JSON.stringify(health, null, 2);

  const list = document.getElementById('valueMetricsList');
  list.replaceChildren(
    el('li', '', `Línea base manual (papel/Excel + carné): ~${vm.baselineManualSeconds} s — ESTIMACIÓN sin cronometrar, pendiente de medir.`),
    el('li', '', `Meta esperada: <= ${vm.targetExpressSeconds} s por préstamo.`),
    el('li', '', vm.observedAvgCheckoutSeconds === null
      ? 'Promedio medido en LabFlow: aún sin préstamos cronometrados en esta instancia.'
      : `Promedio medido en LabFlow: ${vm.observedAvgCheckoutSeconds} s (${vm.measuredLoansCount} préstamos cronometrados).`),
    el('li', '', vm.onTimeReturnRatePct === null
      ? 'Devolución a tiempo: aún sin cierres reales.'
      : `Devolución a tiempo: ${vm.onTimeReturnRatePct} % (${vm.closedLoansCount} cierres reales).`),
    el('li', '', `Préstamos de demostración excluidos de estas métricas: ${vm.excludedDemoLoansCount}.`),
  );
}

async function refreshAll() {
  await Promise.all([loadCatalog(), loadLoans(), loadDashboardAndHealth()]);
}

// Al escanear la etiqueta QR se abre /?equipo=<código>: se precarga el Préstamo Express de ese equipo.
function applyQrDeepLink() {
  const code = new URLSearchParams(window.location.search).get('equipo');
  if (code && /^[A-Za-z0-9-]{4,24}$/.test(code)) {
    document.getElementById('equipmentCode').value = code.toUpperCase();
    switchTab('express');
    showToast(`Equipo ${code.toUpperCase()} cargado desde su código QR.`);
  }
}

function wireEvents() {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('searchInput').addEventListener('input', () => loadCatalog());
  document.getElementById('statusFilter').addEventListener('change', () => loadCatalog());
  document.getElementById('refreshHealthBtn').addEventListener('click', () => loadDashboardAndHealth());

  document.getElementById('resetTimerBtn').addEventListener('click', () => {
    state.expressStartMs = Date.now();
  });

  document.getElementById('qrCloseBtn').addEventListener('click', () => {
    document.getElementById('qrDialog').close();
  });
  document.getElementById('qrUseBtn').addEventListener('click', () => {
    document.getElementById('qrDialog').close();
    document.getElementById('equipmentCode').value = state.activeQrCode || '';
    switchTab('express');
  });

  document.getElementById('returnCancelBtn').addEventListener('click', () => {
    document.getElementById('returnDialog').close();
  });

  document.getElementById('loanForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const elapsedSeconds = Math.max(3, Math.round((Date.now() - state.expressStartMs) / 1000));
    try {
      const created = await apiRequest('/api/loans', {
        method: 'POST',
        body: JSON.stringify({
          equipmentCode: document.getElementById('equipmentCode').value,
          borrowerCode: document.getElementById('borrowerCode').value,
          borrowerName: document.getElementById('borrowerName').value,
          borrowerEmail: document.getElementById('borrowerEmail').value,
          durationHours: Number(document.getElementById('durationHours').value),
          checkoutCondition: document.getElementById('checkoutCondition').value,
          checkoutNotes: document.getElementById('checkoutNotes').value,
          checkoutSeconds: elapsedSeconds,
        }),
      });
      document.getElementById('loanForm').reset();
      state.expressStartMs = Date.now();
      showToast(`Préstamo ${created.id} registrado en ${created.checkoutSeconds} s.`);
      await refreshAll();
      switchTab('returns');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('returnForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const loanId = document.getElementById('returnLoanId').value;
    try {
      const closed = await apiRequest(`/api/loans/${encodeURIComponent(loanId)}/return`, {
        method: 'POST',
        body: JSON.stringify({
          returnCondition: document.getElementById('returnCondition').value,
          returnNotes: document.getElementById('returnNotes').value,
        }),
      });
      document.getElementById('returnDialog').close();
      showToast(`Devolución ${closed.id} cerrada. Equipo ahora: ${closed.equipmentNewStatus}.`);
      await refreshAll();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  window.setInterval(() => {
    const secs = Math.floor((Date.now() - state.expressStartMs) / 1000);
    document.getElementById('expressTimer').textContent = `${secs} s`;
  }, 1000);
}

wireEvents();
applyQrDeepLink();
refreshAll().catch((err) => showToast(err.message, true));
