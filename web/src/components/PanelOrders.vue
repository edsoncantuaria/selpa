<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { api, money, parseMoney, type NotifyFn, type Order, type Payment, type Product, type StoreInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiDrawer from "./UiDrawer.vue";
import UiMenu, { type MenuItem } from "./UiMenu.vue";
import UiModal from "./UiModal.vue";
import UiSelect from "./UiSelect.vue";

const props = defineProps<{
  t: Messages;
  locale: Locale;
  store: StoreInfo;
  notify: NotifyFn;
  quickFilter: "all" | "open";
}>();
const emit = defineEmits<{ "update:quickFilter": [value: "all" | "open"]; changed: [] }>();

const orders = ref<Order[]>([]);
const products = ref<Product[]>([]);
const search = ref("");
const statusFilter = ref("");
const error = ref("");
const loading = ref(true);
const showForm = ref(false);
const selectedOrderId = ref<string | null>(null);
const chargeOrder = ref<Order | null>(null);
const chargeResult = ref<Payment | null>(null);
const form = reactive({ customerName: "", customerContact: "", lines: [{ productId: "", qty: 1 }] });
const charge = reactive({ provider: "pix", amount: "", installments: "1" });

const selectedOrder = computed(() => orders.value.find((o) => o.id === selectedOrderId.value) ?? null);

const productOptions = computed(() => products.value.filter((p) => p.active).map((p) => ({
  value: p.id, label: `${p.name} — ${money(p.priceCents, props.store.currency, localeTag[props.locale])} (${p.stock})`,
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
  () => Boolean(search.value.trim() || statusFilter.value || props.quickFilter === "open"),
);

const visibleOrders = computed(() => {
  const q = search.value.trim().toLowerCase();
  return orders.value.filter((o) => {
    if (props.quickFilter === "open" && ["entregue", "cancelado"].includes(o.status)) return false;
    if (statusFilter.value && o.status !== statusFilter.value) return false;
    if (q) {
      const hay = `${o.code} ${o.customerName} ${o.customerContact} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    novo: props.t.statusNovo, confirmado: props.t.statusConfirmado, separando: props.t.statusSeparando,
    entregue: props.t.statusEntregue, cancelado: props.t.statusCancelado,
  };
  return map[status] ?? status;
}
function statusClass(status: string): string {
  return { novo: "info", confirmado: "ok", separando: "aviso", entregue: "ok", cancelado: "erro" }[status] ?? "neutro";
}

function rowMenuItems(order: Order): MenuItem[] {
  return [
    { id: "details", label: props.t.viewDetails },
    ...(order.balanceCents > 0 && order.status !== "cancelado" ? [{ id: "charge", label: props.t.charge }] : []),
  ];
}

function onRowMenu(order: Order, id: string): void {
  if (id === "details") selectedOrderId.value = order.id;
  else if (id === "charge") openCharge(order);
}

function clearFilters(): void {
  search.value = "";
  statusFilter.value = "";
  emit("update:quickFilter", "all");
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [o, p] = await Promise.all([
      api<{ orders: Order[] }>("/api/orders"),
      api<{ products: Product[] }>("/api/products"),
    ]);
    orders.value = o.orders; products.value = p.products;
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
  loading.value = false;
}
onMounted(load);

function openNew(): void {
  error.value = "";
  Object.assign(form, { customerName: "", customerContact: "", lines: [{ productId: productOptions.value[0]?.value ?? "", qty: 1 }] });
  showForm.value = true;
}
async function create(): Promise<void> {
  error.value = "";
  try {
    const created = await api<{ order?: Order }>("/api/orders", {
      method: "POST",
      body: JSON.stringify({ customerName: form.customerName, customerContact: form.customerContact, items: form.lines.filter((l) => l.productId) }),
    });
    showForm.value = false;
    await load();
    emit("changed");
    const target = created.order ? orders.value.find((o) => o.id === created.order?.id) : orders.value[0];
    props.notify(
      props.t.orderCreated,
      target && target.balanceCents > 0 ? { label: props.t.charge, onClick: () => openCharge(target) } : undefined,
    );
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function changeStatus(order: Order, status: string): Promise<void> {
  await api(`/api/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
  props.notify(props.t.statusUpdated);
  await load();
  emit("changed");
}
function openCharge(order: Order): void {
  error.value = "";
  chargeOrder.value = order; chargeResult.value = null;
  charge.amount = (order.balanceCents / 100).toFixed(2).replace(".", ",");
  charge.provider = "pix"; charge.installments = "1";
}
async function createCharge(): Promise<void> {
  if (!chargeOrder.value) return;
  error.value = "";
  try {
    const data = await api<{ payment: Payment }>(`/api/orders/${chargeOrder.value.id}/payments`, {
      method: "POST",
      body: JSON.stringify({ provider: charge.provider, amountCents: parseMoney(charge.amount), installments: Number(charge.installments) }),
    });
    chargeResult.value = data.payment;
    await load();
    emit("changed");
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function copyPix(): Promise<void> {
  if (chargeResult.value?.pixCode) {
    await navigator.clipboard.writeText(chargeResult.value.pixCode);
    props.notify(props.t.copied);
  }
}
const fmt = (cents: number): string => money(cents, props.store.currency, localeTag[props.locale]);
</script>

<template>
  <div>
    <div class="topo">
      <h1>{{ t.ordersTitle }}</h1><div class="spacer" />
      <button class="btn btn-acao" @click="openNew">{{ t.newOrder }}</button>
    </div>
    <p class="sub">{{ t.ordersSub }}</p>
    <div v-if="error && !showForm && !chargeOrder" class="erro-box" role="alert">{{ error }}</div>

    <div class="barra-acoes">
      <input
        v-model="search"
        class="busca"
        type="text"
        :placeholder="t.searchOrdersPlaceholder"
        :aria-label="t.searchOrdersPlaceholder"
      />
      <div class="filtro-select">
        <UiSelect v-model="statusFilter" :options="statusFilterOptions" :label="t.statusTitle" />
      </div>
    </div>

    <div v-if="quickFilter === 'open' || statusFilter" class="chips-filtro">
      <button
        v-if="quickFilter === 'open'"
        type="button"
        class="chip-filtro info"
        @click="emit('update:quickFilter', 'all')"
      >
        <span>{{ t.filterOpenOrders }}</span>
        <span aria-hidden="true">×</span>
      </button>
      <button
        v-if="statusFilter"
        type="button"
        class="chip-filtro"
        @click="statusFilter = ''"
      >
        <span>{{ statusLabel(statusFilter) }}</span>
        <span aria-hidden="true">×</span>
      </button>
    </div>

    <p v-if="loading">{{ t.loading }}</p>
    <div v-else-if="!orders.length" class="vazio">
      <p>{{ t.emptyOrders }}</p>
      <button class="btn btn-acao" @click="openNew">{{ t.newOrder }}</button>
    </div>
    <div v-else-if="!visibleOrders.length" class="vazio">
      <p>{{ t.noResults }}</p>
      <button v-if="hasActiveFilters" class="btn btn-vazado" @click="clearFilters">{{ t.clearFilters }}</button>
    </div>
    <div v-else class="tabela-wrap">
      <table>
        <thead>
          <tr>
            <th>{{ t.ordersTitle }}</th><th>{{ t.customer }}</th><th>{{ t.total }}</th><th>{{ t.paid }} / {{ t.balance }}</th><th>{{ t.statusTitle }}</th><th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in visibleOrders" :key="order.id" class="linha-clicavel" @click="selectedOrderId = order.id">
            <td>
              <strong class="num">{{ order.code }}</strong>
              <div class="itens-pedido">{{ order.source === "mcp" ? t.sourceMcp : t.sourcePanel }} · {{ new Date(order.createdAt).toLocaleDateString(localeTag[locale]) }}</div>
              <div class="itens-pedido">{{ order.items.map((i) => `${i.qty}× ${i.name}`).join(", ") }}</div>
            </td>
            <td>{{ order.customerName }}<div class="itens-pedido">{{ order.customerContact }}</div></td>
            <td class="num"><strong>{{ fmt(order.totalCents) }}</strong></td>
            <td class="num">{{ fmt(order.paidCents) }} / {{ fmt(order.balanceCents) }}</td>
            <td>
              <span class="selo" :class="statusClass(order.status)">{{ statusLabel(order.status) }}</span>
            </td>
            <td @click.stop>
              <div class="acoes-celula">
                <button
                  v-if="order.balanceCents > 0 && order.status !== 'cancelado'"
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
      :subtitle="`${selectedOrder.source === 'mcp' ? t.sourceMcp : t.sourcePanel} · ${new Date(selectedOrder.createdAt).toLocaleDateString(localeTag[locale])}`"
      :close-label="t.close"
      @close="selectedOrderId = null"
    >
      <div class="detalhe-bloco">
        <div class="detalhe-linha"><span>{{ t.customer }}</span><strong>{{ selectedOrder.customerName }}</strong></div>
        <div v-if="selectedOrder.customerContact" class="detalhe-linha"><span>{{ t.contact }}</span><span>{{ selectedOrder.customerContact }}</span></div>
        <div class="detalhe-linha"><span>{{ t.total }}</span><strong class="num">{{ fmt(selectedOrder.totalCents) }}</strong></div>
        <div class="detalhe-linha"><span>{{ t.paid }} / {{ t.balance }}</span><span class="num">{{ fmt(selectedOrder.paidCents) }} / {{ fmt(selectedOrder.balanceCents) }}</span></div>
      </div>

      <label class="campo" style="margin-top:14px">
        <span>{{ t.statusTitle }}</span>
        <UiSelect
          :model-value="selectedOrder.status"
          :options="statusOptions"
          :label="t.statusTitle"
          @update:model-value="changeStatus(selectedOrder, $event)"
        />
      </label>

      <div class="detalhe-itens">
        <h3>{{ t.items }}</h3>
        <div v-for="item in selectedOrder.items" :key="item.id" class="ferramenta-linha">
          <span><strong>{{ item.qty }}×</strong> {{ item.name }} <code class="mono">{{ item.sku }}</code></span>
          <span class="spacer" />
          <span class="num">{{ fmt(item.subtotalCents) }}</span>
        </div>
      </div>

      <template #footer>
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

    <UiModal v-if="showForm" :title="t.newOrder" @close="showForm = false">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <div class="grade-campos">
        <label class="campo"><span>{{ t.customer }}</span><input v-model="form.customerName" type="text" /></label>
        <label class="campo"><span>{{ t.contact }}</span><input v-model="form.customerContact" type="text" /></label>
      </div>
      <div v-for="(line, i) in form.lines" :key="i" class="grade-campos">
        <label class="campo"><span>{{ t.navCatalog }}</span>
          <UiSelect v-model="line.productId" :options="productOptions" :label="t.navCatalog" /></label>
        <label class="campo"><span>{{ t.qty }}</span><input v-model.number="line.qty" type="number" min="1" /></label>
      </div>
      <button class="btn btn-vazado btn-pequeno" @click="form.lines.push({ productId: productOptions[0]?.value ?? '', qty: 1 })">{{ t.addItem }}</button>
      <div class="modal-acoes">
        <button class="btn btn-vazado" @click="showForm = false">{{ t.cancel }}</button>
        <button class="btn btn-acao" @click="create">{{ t.createOrder }}</button>
      </div>
    </UiModal>

    <UiModal v-if="chargeOrder" :title="`${t.charge} ${chargeOrder.code}`" @close="chargeOrder = null">
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <p class="sub">{{ t.partialHint }}</p>
      <div class="grade-campos">
        <label class="campo"><span>{{ t.provider }}</span>
          <UiSelect v-model="charge.provider" :options="providerOptions" :label="t.provider" /></label>
        <label class="campo"><span>{{ t.amount }}</span><input v-model="charge.amount" type="text" inputmode="decimal" /></label>
        <label class="campo"><span>{{ t.installments }}</span>
          <UiSelect v-model="charge.installments" :options="installmentOptions" :label="t.installments" /></label>
      </div>
      <div v-if="chargeResult" class="secao" style="margin-top:14px">
        <p v-if="chargeResult.pixCode" class="mono" style="word-break:break-all">{{ chargeResult.pixCode }}</p>
        <button v-if="chargeResult.pixCode" class="btn btn-acao btn-pequeno" @click="copyPix">{{ t.copyPix }}</button>
        <a v-if="chargeResult.checkoutUrl" class="btn btn-acao btn-pequeno" :href="chargeResult.checkoutUrl" target="_blank" rel="noreferrer">{{ t.openCheckout }}</a>
      </div>
      <div class="modal-acoes">
        <button class="btn btn-vazado" @click="chargeOrder = null">{{ t.cancel }}</button>
        <button class="btn btn-acao" @click="createCharge">{{ t.chargeNow }}</button>
      </div>
    </UiModal>
  </div>
</template>
