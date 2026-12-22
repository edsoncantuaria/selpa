<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Plus, Receipt, X } from "lucide-vue-next";
import { api, money, parseMoney, providerName, type NotifyFn, type Order, type Payment, type Product, type StoreInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiDrawer from "./UiDrawer.vue";
import UiMenu, { type MenuItem } from "./UiMenu.vue";
import UiModal from "./UiModal.vue";
import UiSelect from "./UiSelect.vue";
import UiNumber from "./UiNumber.vue";
import ReceiptModal from "./ReceiptModal.vue";
import { orderStatusLabel, payStatusClass, payStatusLabel } from "../labels";

export type OrdersView = "all" | "open" | "delivered" | "cancelled";

const props = defineProps<{
  t: Messages;
  locale: Locale;
  store: StoreInfo;
  notify: NotifyFn;
  view: OrdersView;
  search: string;
}>();
const emit = defineEmits<{
  "update:search": [value: string];
  "update:view": [value: OrdersView];
  changed: [];
}>();

const orders = ref<Order[]>([]);
const products = ref<Product[]>([]);
const payments = ref<Payment[]>([]);
const statusFilter = ref("");
const error = ref("");
const formError = ref("");
const chargeError = ref("");
const loading = ref(true);
const showForm = ref(false);
const selectedOrderId = ref<string | null>(null);
const chargeOrder = ref<Order | null>(null);
const chargeResult = ref<Payment | null>(null);
const form = reactive({ customerName: "", customerContact: "", lines: [{ productId: "", qty: 1 }] });
const charge = reactive({ provider: "pix", amount: "", installments: "1" });

const receiptOrder = ref<Order | null>(null);
const pendingAction = ref<{ kind: "confirm" | "cancel"; payment: Payment } | null>(null);
const orderToCancel = ref<Order | null>(null);
const actionError = ref("");

const selectedOrder = computed(() => orders.value.find((o) => o.id === selectedOrderId.value) ?? null);
const selectedPayments = computed(() =>
  selectedOrder.value ? payments.value.filter((p) => p.orderId === selectedOrder.value?.id) : [],
);

const productOptions = computed(() => products.value.filter((p) => p.active).map((p) => ({
  value: p.id,
  label: `${p.name} — ${money(p.priceCents, props.store.currency, localeTag[props.locale])} (${p.stock})`,
})));
const statusOptions = computed(() => ["novo", "confirmado", "separando", "entregue", "cancelado"].map((s) => ({
  value: s, label: statusLabel(s),
})));
const statusFilterOptions = computed(() => [
  { value: "", label: props.t.allStatuses },
  ...statusOptions.value,
]);
const providerOptions = [
  { value: "pix", label: "Pix" },
  { value: "mercadopago", label: "Mercado Pago" },
  { value: "stripe", label: "Stripe" },
];
const installmentOptions = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}x` }));

const hasActiveFilters = computed(
  () => Boolean(props.search.trim() || statusFilter.value || props.view !== "all"),
);

const visibleOrders = computed(() => {
  const q = props.search.trim().toLowerCase();
  return orders.value.filter((o) => {
    if (props.view === "open" && ["entregue", "cancelado"].includes(o.status)) return false;
    if (props.view === "delivered" && o.status !== "entregue") return false;
    if (props.view === "cancelled" && o.status !== "cancelado") return false;
    if (statusFilter.value && o.status !== statusFilter.value) return false;
    if (q) {
      const hay = `${o.code} ${o.customerName} ${o.customerContact} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const statusLabel = (status: string): string => orderStatusLabel(props.t, status);
function statusClass(status: string): string {
  return ({ novo: "info", confirmado: "ok", separando: "aviso", entregue: "ok", cancelado: "erro" } as Record<string, string>)[status] ?? "neutro";
}
function rowMenuItems(order: Order): MenuItem[] {
  return [
    { id: "details", label: props.t.viewDetails },
    { id: "receipt", label: props.t.receiptOpen },
    ...(order.balanceCents > 0 && order.status !== "cancelado" ? [{ id: "charge", label: props.t.charge }] : []),
  ];
}
function onRowMenu(order: Order, id: string): void {
  if (id === "details") selectedOrderId.value = order.id;
  else if (id === "charge") openCharge(order);
  else if (id === "receipt") receiptOrder.value = order;
}
function clearFilters(): void {
  emit("update:search", "");
  statusFilter.value = "";
  emit("update:view", "all");
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [o, p, pay] = await Promise.all([
      api<{ orders: Order[] }>("/api/orders"),
      api<{ products: Product[] }>("/api/products"),
      api<{ payments: Payment[] }>("/api/payments"),
    ]);
    orders.value = o.orders;
    products.value = p.products;
    payments.value = pay.payments;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "";
  }
  loading.value = false;
}
onMounted(load);

function openNew(): void {
  formError.value = "";
  Object.assign(form, {
    customerName: "", customerContact: "",
    lines: [{ productId: productOptions.value[0]?.value ?? "", qty: 1 }],
  });
  showForm.value = true;
}
async function create(): Promise<void> {
  formError.value = "";
  try {
    const created = await api<{ order?: Order }>("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        customerName: form.customerName,
        customerContact: form.customerContact,
        items: form.lines.filter((l) => l.productId),
      }),
    });
    showForm.value = false;
    await load();
    emit("changed");
    const target = created.order ? orders.value.find((o) => o.id === created.order?.id) : orders.value[0];
    props.notify(
      props.t.orderCreated,
      target && target.balanceCents > 0 ? { label: props.t.charge, onClick: () => openCharge(target) } : undefined,
    );
  } catch (err) {
    formError.value = err instanceof Error ? err.message : "";
  }
}
async function changeStatus(order: Order, status: string): Promise<void> {
  error.value = "";
  try {
    await api(`/api/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    props.notify(props.t.statusUpdated);
    await load();
    emit("changed");
  } catch (err) {
    error.value = err instanceof Error ? err.message : "";
  }
}
function openCharge(order: Order): void {
  chargeError.value = "";
  chargeOrder.value = order;
  chargeResult.value = null;
  charge.amount = (order.balanceCents / 100).toLocaleString(localeTag[props.locale], { minimumFractionDigits: 2, useGrouping: false });
  charge.provider = "pix";
  charge.installments = "1";
}
async function createCharge(): Promise<void> {
  if (!chargeOrder.value) return;
  chargeError.value = "";
  try {
    const data = await api<{ payment: Payment }>(`/api/orders/${chargeOrder.value.id}/payments`, {
      method: "POST",
      body: JSON.stringify({
        provider: charge.provider,
        amountCents: parseMoney(charge.amount),
        installments: Number(charge.installments),
      }),
    });
    chargeResult.value = data.payment;
    await load();
    emit("changed");
  } catch (err) {
    chargeError.value = err instanceof Error ? err.message : "";
  }
}
function pickStatus(order: Order, status: string): void {
  if (status === order.status) return;
  if (status === "cancelado") orderToCancel.value = order;
  else void changeStatus(order, status);
}
async function cancelOrder(): Promise<void> {
  const order = orderToCancel.value;
  if (!order) return;
  orderToCancel.value = null;
  await changeStatus(order, "cancelado");
}
function askPayment(kind: "confirm" | "cancel", payment: Payment): void {
  actionError.value = "";
  pendingAction.value = { kind, payment };
}
async function runPaymentAction(): Promise<void> {
  const action = pendingAction.value;
  if (!action) return;
  actionError.value = "";
  try {
    await api(`/api/payments/${action.payment.id}/${action.kind}`, { method: "POST", body: "{}" });
    pendingAction.value = null;
    props.notify(action.kind === "confirm" ? props.t.pixConfirmed : props.t.chargeCancelled);
    await load();
    emit("changed");
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : "";
  }
}
function closeCharge(): void {
  chargeOrder.value = null;
  chargeResult.value = null;
  chargeError.value = "";
}
async function copyPix(): Promise<void> {
  if (!chargeResult.value?.pixCode) return;
  try {
    await navigator.clipboard.writeText(chargeResult.value.pixCode);
    props.notify(props.t.copied);
  } catch {
    props.notify(props.t.copyPix);
  }
}
const fmt = (cents: number): string => money(cents, props.store.currency, localeTag[props.locale]);
const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString(localeTag[props.locale]);
const fmtDateTime = (iso: string): string => new Date(iso).toLocaleString(localeTag[props.locale]);

defineExpose({ openNew });
</script>

<template>
  <div class="painel-area">
    <div v-if="error && !showForm && !chargeOrder" class="erro-box" role="alert">{{ error }}</div>

    <div class="barra-acoes">
      <input
        class="busca"
        type="text"
        :value="search"
        :placeholder="t.searchOrdersPlaceholder"
        :aria-label="t.searchOrdersPlaceholder"
        @input="emit('update:search', ($event.target as HTMLInputElement).value)"
      />
      <div class="filtro-select">
        <UiSelect v-model="statusFilter" :options="statusFilterOptions" :label="t.statusTitle" />
      </div>
    </div>

    <div v-if="hasActiveFilters" class="filtros-ativos">
      <button v-if="view === 'open'" type="button" class="chip-filtro info" @click="emit('update:view', 'all')">
        <span>{{ t.filterOpenOrders }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="view === 'delivered'" type="button" class="chip-filtro ok" @click="emit('update:view', 'all')">
        <span>{{ t.filterDelivered }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="view === 'cancelled'" type="button" class="chip-filtro erro" @click="emit('update:view', 'all')">
        <span>{{ t.filterCancelled }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="statusFilter" type="button" class="chip-filtro" @click="statusFilter = ''">
        <span>{{ statusLabel(statusFilter) }}</span><X :size="12" aria-hidden="true" />
      </button>
      <button v-if="search.trim()" type="button" class="chip-filtro" @click="emit('update:search', '')">
        <span>“{{ search.trim() }}”</span><X :size="12" aria-hidden="true" />
      </button>
      <button type="button" class="btn btn-texto btn-pequeno" @click="clearFilters">{{ t.clearFilters }}</button>
    </div>

    <p v-if="loading" class="estado-vazio">{{ t.loading }}</p>
    <div v-else-if="!orders.length" class="vazio">
      <p>{{ t.emptyOrders }}</p>
      <button type="button" class="btn btn-vazado" @click="openNew">{{ t.newOrder }}</button>
    </div>
    <div v-else-if="!visibleOrders.length" class="vazio">
      <p>{{ t.noResults }}</p>
      <button v-if="hasActiveFilters" type="button" class="btn btn-vazado" @click="clearFilters">{{ t.clearFilters }}</button>
    </div>
    <div v-else class="tabela-wrap">
      <table class="tabela">
        <thead>
          <tr>
            <th>{{ t.order }}</th>
            <th>{{ t.customer }}</th>
            <th class="num">{{ t.total }}</th>
            <th class="num">{{ t.paid }} / {{ t.balance }}</th>
            <th>{{ t.statusTitle }}</th>
            <th><span class="sr-only">{{ t.moreActions }}</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in visibleOrders" :key="order.id" class="linha-clicavel" @click="selectedOrderId = order.id">
            <td>
              <strong class="num">{{ order.code }}</strong>
              <div class="itens-pedido">{{ order.source === "mcp" ? t.sourceMcp : t.sourcePanel }} · {{ fmtDate(order.createdAt) }}</div>
              <div class="itens-pedido">{{ order.items.map((i) => `${i.qty}× ${i.name}`).join(", ") }}</div>
            </td>
            <td>
              <strong>{{ order.customerName }}</strong>
              <div v-if="order.customerContact" class="itens-pedido">{{ order.customerContact }}</div>
            </td>
            <td class="num" :data-label="t.total"><strong>{{ fmt(order.totalCents) }}</strong></td>
            <td class="num" :data-label="`${t.paid} / ${t.balance}`">{{ fmt(order.paidCents) }} / {{ fmt(order.balanceCents) }}</td>
            <td :data-label="t.statusTitle"><span class="selo" :class="statusClass(order.status)">{{ statusLabel(order.status) }}</span></td>
            <td @click.stop>
              <div class="acoes-celula">
                <button
                  v-if="order.balanceCents > 0 && order.status !== 'cancelado'"
                  type="button"
                  class="btn btn-acao btn-pequeno"
                  @click="openCharge(order)"
                >
                  {{ t.charge }}
                </button>
                <UiMenu :items="rowMenuItems(order)" :label="`${t.moreActions}: ${order.code}`" compact @select="onRowMenu(order, $event)" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiDrawer
      v-if="selectedOrder"
      :title="`${t.orderDetails} ${selectedOrder.code}`"
      :subtitle="`${selectedOrder.source === 'mcp' ? t.sourceMcp : t.sourcePanel} · ${fmtDateTime(selectedOrder.createdAt)}`"
      :close-label="t.close"
      @close="selectedOrderId = null"
    >
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <div class="detalhe-bloco">
        <div class="detalhe-linha"><span>{{ t.customer }}</span><strong>{{ selectedOrder.customerName }}</strong></div>
        <div v-if="selectedOrder.customerContact" class="detalhe-linha"><span>{{ t.contact }}</span><span>{{ selectedOrder.customerContact }}</span></div>
        <div class="detalhe-linha"><span>{{ t.total }}</span><strong class="num">{{ fmt(selectedOrder.totalCents) }}</strong></div>
        <div class="detalhe-linha"><span>{{ t.paid }} / {{ t.balance }}</span><span class="num">{{ fmt(selectedOrder.paidCents) }} / {{ fmt(selectedOrder.balanceCents) }}</span></div>
      </div>

      <div class="campo" style="margin-top:14px">
        <span class="campo-rotulo">{{ t.statusTitle }}</span>
        <UiSelect
          :model-value="selectedOrder.status"
          :options="statusOptions"
          :label="t.statusTitle"
          @update:model-value="pickStatus(selectedOrder, $event)"
        />
      </div>

      <div class="detalhe-itens">
        <h3>{{ t.items }}</h3>
        <div v-for="item in selectedOrder.items" :key="item.id" class="ferramenta-linha">
          <span><strong>{{ item.qty }}×</strong> {{ item.name }} <code class="mono">{{ item.sku }}</code></span>
          <span class="spacer" />
          <span class="num">{{ fmt(item.subtotalCents) }}</span>
        </div>
      </div>

      <div class="detalhe-itens">
        <h3>{{ t.paymentsTitle }}</h3>
        <p v-if="!selectedPayments.length" class="sub">{{ t.paymentsEmpty }}</p>
        <div v-for="payment in selectedPayments" :key="payment.id" class="ferramenta-linha">
          <span>
            <strong>{{ providerName(payment.provider) }}</strong> · {{ payment.installments }}x
            <span class="itens-pedido">{{ fmtDateTime(payment.createdAt) }}</span>
          </span>
          <span class="spacer" />
          <span class="num">{{ fmt(payment.amountCents) }}</span>
          <span class="selo" :class="payStatusClass(payment.status)">{{ payStatusLabel(t, payment.status) }}</span>
          <span v-if="payment.status === 'pendente'" class="pagamento-acoes">
            <button v-if="payment.provider === 'pix'" type="button" class="btn btn-vazado btn-pequeno" @click="askPayment('confirm', payment)">{{ t.confirmPix }}</button>
            <button type="button" class="btn btn-texto btn-pequeno btn-perigo-texto" @click="askPayment('cancel', payment)">{{ t.cancelCharge }}</button>
          </span>
        </div>
      </div>

      <template #footer>
        <button type="button" class="btn btn-vazado" @click="receiptOrder = selectedOrder">
          <Receipt :size="14" aria-hidden="true" /> {{ t.receipt }}
        </button>
        <div class="spacer" />
        <button type="button" class="btn btn-vazado" @click="selectedOrderId = null">{{ t.close }}</button>
        <button
          v-if="selectedOrder.balanceCents > 0 && selectedOrder.status !== 'cancelado'"
          type="button"
          class="btn btn-acao"
          @click="openCharge(selectedOrder)"
        >
          {{ t.charge }}
        </button>
      </template>
    </UiDrawer>

    <UiModal
      v-if="pendingAction"
      :title="pendingAction.kind === 'confirm' ? t.confirmPixTitle : t.cancelCharge"
      :close-label="t.close"
      @close="pendingAction = null"
    >
      <div v-if="actionError" class="erro-box" role="alert">{{ actionError }}</div>
      <p><strong class="num">{{ fmt(pendingAction.payment.amountCents) }}</strong> · {{ providerName(pendingAction.payment.provider) }}</p>
      <p class="sub">{{ pendingAction.kind === "confirm" ? t.confirmPixBody : t.cancelChargeBody }}</p>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="pendingAction = null">{{ t.keep }}</button>
        <button type="button" class="btn" :class="pendingAction.kind === 'confirm' ? 'btn-acao' : 'btn-perigo'" @click="runPaymentAction">
          {{ pendingAction.kind === "confirm" ? t.confirmPix : t.cancelCharge }}
        </button>
      </div>
    </UiModal>

    <UiModal v-if="orderToCancel" :title="`${t.cancelOrderTitle} ${orderToCancel.code}`" :close-label="t.close" @close="orderToCancel = null">
      <p>{{ t.cancelOrderBody }}</p>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="orderToCancel = null">{{ t.keep }}</button>
        <button type="button" class="btn btn-perigo" @click="cancelOrder">{{ t.cancelOrderTitle }}</button>
      </div>
    </UiModal>

    <UiModal v-if="showForm" :title="t.newOrder" :close-label="t.close" @close="showForm = false">
      <div v-if="formError" class="erro-box" role="alert">{{ formError }}</div>
      <div class="grade-campos">
        <label class="campo"><span>{{ t.customer }}</span><input v-model="form.customerName" type="text" /></label>
        <label class="campo"><span>{{ t.contact }}</span><input v-model="form.customerContact" type="text" /></label>
      </div>
      <div v-for="(line, index) in form.lines" :key="index" class="linha-item-form">
        <div class="campo">
          <span class="campo-rotulo">{{ t.navCatalog }}</span>
          <UiSelect v-model="line.productId" :options="productOptions" :label="t.navCatalog" />
        </div>
        <div class="campo">
          <span class="campo-rotulo">{{ t.qty }}</span>
          <UiNumber v-model="line.qty" :label="t.qty" :min="1" :max="999" />
        </div>
        <button
          v-if="form.lines.length > 1"
          type="button"
          class="btn btn-vazado btn-icone"
          :aria-label="t.removeItem"
          @click="form.lines.splice(index, 1)"
        >
          <X :size="14" aria-hidden="true" />
        </button>
      </div>
      <button type="button" class="btn btn-vazado btn-pequeno" @click="form.lines.push({ productId: productOptions[0]?.value ?? '', qty: 1 })">
        <Plus :size="14" aria-hidden="true" /> {{ t.addItem }}
      </button>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="showForm = false">{{ t.cancel }}</button>
        <button type="button" class="btn btn-acao" @click="create">{{ t.createOrder }}</button>
      </div>
    </UiModal>

    <UiModal v-if="chargeOrder" :title="`${t.charge} ${chargeOrder.code}`" :close-label="t.close" @close="closeCharge">
      <div v-if="chargeError" class="erro-box" role="alert">{{ chargeError }}</div>
      <p class="sub">{{ t.partialHint }}</p>
      <div class="grade-campos">
        <div class="campo">
          <span class="campo-rotulo">{{ t.provider }}</span>
          <UiSelect v-model="charge.provider" :options="providerOptions" :label="t.provider" />
        </div>
        <label class="campo"><span>{{ t.amount }}</span><input v-model="charge.amount" type="text" inputmode="decimal" /></label>
        <div class="campo">
          <span class="campo-rotulo">{{ t.installments }}</span>
          <UiSelect v-model="charge.installments" :options="installmentOptions" :label="t.installments" />
        </div>
      </div>
      <div v-if="chargeResult" class="cobranca-resultado">
        <p v-if="chargeResult.pixCode" class="mono pix-code">{{ chargeResult.pixCode }}</p>
        <button v-if="chargeResult.pixCode" type="button" class="btn btn-acao btn-pequeno" @click="copyPix">{{ t.copyPix }}</button>
        <a v-if="chargeResult.checkoutUrl" class="btn btn-acao btn-pequeno" :href="chargeResult.checkoutUrl" target="_blank" rel="noreferrer">{{ t.openCheckout }}</a>
        <p class="sub">{{ t.paymentPendingNote }}</p>
      </div>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="closeCharge">{{ chargeResult ? t.close : t.cancel }}</button>
        <button type="button" class="btn btn-acao" @click="createCharge">{{ t.chargeNow }}</button>
      </div>
    </UiModal>

    <ReceiptModal v-if="receiptOrder" :t="t" :locale="locale" :store="store" :notify="notify" :order="receiptOrder" @close="receiptOrder = null" />
  </div>
</template>
