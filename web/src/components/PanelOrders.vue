<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { api, money, parseMoney, type Order, type Payment, type Product, type StoreInfo } from "../api";
import type { Locale, Messages } from "../i18n";
import { localeTag } from "../i18n";
import UiModal from "./UiModal.vue";
import UiSelect from "./UiSelect.vue";

const props = defineProps<{ t: Messages; locale: Locale; store: StoreInfo; notify: (msg: string) => void }>();
const orders = ref<Order[]>([]);
const products = ref<Product[]>([]);
const error = ref("");
const loading = ref(true);
const showForm = ref(false);
const chargeOrder = ref<Order | null>(null);
const chargeResult = ref<Payment | null>(null);
const form = reactive({ customerName: "", customerContact: "", lines: [{ productId: "", qty: 1 }] });
const charge = reactive({ provider: "pix", amount: "", installments: "1" });

const productOptions = computed(() => products.value.filter((p) => p.active).map((p) => ({
  value: p.id, label: `${p.name} — ${money(p.priceCents, props.store.currency, localeTag[props.locale])} (${p.stock})`,
})));
const statusOptions = computed(() => ["novo", "confirmado", "separando", "entregue", "cancelado"].map((s) => ({
  value: s, label: statusLabel(s),
})));
const providerOptions = [
  { value: "pix", label: "Pix" },
  { value: "mercadopago", label: "Mercado Pago" },
  { value: "stripe", label: "Stripe" },
];
const installmentOptions = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}x` }));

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
function statusIcon(status: string): string {
  return { novo: "●", confirmado: "✓", separando: "◐", entregue: "✓✓", cancelado: "✕" }[status] ?? "●";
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
  Object.assign(form, { customerName: "", customerContact: "", lines: [{ productId: productOptions.value[0]?.value ?? "", qty: 1 }] });
  showForm.value = true;
}
async function create(): Promise<void> {
  error.value = "";
  try {
    await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({ customerName: form.customerName, customerContact: form.customerContact, items: form.lines.filter((l) => l.productId) }),
    });
    showForm.value = false;
    await load();
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function changeStatus(order: Order, status: string): Promise<void> {
  await api(`/api/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
  await load();
}
function openCharge(order: Order): void {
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
    <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
    <p v-if="loading">{{ t.loading }}</p>
    <div v-else-if="!orders.length" class="vazio">{{ t.emptyOrders }}</div>
    <div v-else class="tabela-wrap">
      <table>
        <thead>
          <tr>
            <th>{{ t.ordersTitle }}</th><th>{{ t.customer }}</th><th>{{ t.total }}</th><th>{{ t.paid }} / {{ t.balance }}</th><th>{{ t.statusTitle }}</th><th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in orders" :key="order.id">
            <td>
              <strong class="num">{{ order.code }}</strong>
              <div class="itens-pedido">{{ order.source === "mcp" ? t.sourceMcp : t.sourcePanel }} · {{ new Date(order.createdAt).toLocaleDateString(localeTag[locale]) }}</div>
              <div class="itens-pedido">{{ order.items.map((i) => `${i.qty}× ${i.name}`).join(", ") }}</div>
            </td>
            <td>{{ order.customerName }}<div class="itens-pedido">{{ order.customerContact }}</div></td>
            <td class="num"><strong>{{ fmt(order.totalCents) }}</strong></td>
            <td class="num">{{ fmt(order.paidCents) }} / {{ fmt(order.balanceCents) }}</td>
            <td>
              <span class="selo" :class="statusClass(order.status)">{{ statusIcon(order.status) }} {{ statusLabel(order.status) }}</span>
              <div style="margin-top:8px; min-width:150px">
                <UiSelect :model-value="order.status" :options="statusOptions" :label="t.statusTitle" @update:model-value="changeStatus(order, $event)" />
              </div>
            </td>
            <td><button v-if="order.balanceCents > 0 && order.status !== 'cancelado'" class="btn btn-acao btn-pequeno" @click="openCharge(order)">{{ t.charge }}</button></td>
          </tr>
        </tbody>
      </table>
    </div>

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
