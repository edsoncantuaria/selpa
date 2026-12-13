<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { api, money, type StoreInfo, type ToastAction } from "./api";
import { messages, localeTag, type Locale } from "./i18n";
import PanelCatalog from "./components/PanelCatalog.vue";
import PanelOrders from "./components/PanelOrders.vue";
import PanelMcp from "./components/PanelMcp.vue";
import PanelStore from "./components/PanelStore.vue";
import LangSwitch from "./components/LangSwitch.vue";

type View = "landing" | "login" | "register" | "forgot" | "reset" | "panel";
type Tab = "catalog" | "orders" | "mcp" | "store";

const locale = ref<Locale>((localStorage.getItem("selpa-locale") as Locale) || "pt");
const t = computed(() => messages[locale.value]);
const view = ref<View>("landing");
const tab = ref<Tab>("catalog");
const catalogQuickFilter = ref<"all" | "lowStock">("all");
const ordersQuickFilter = ref<"all" | "open">("all");
const store = ref<StoreInfo | null>(null);
const ownerName = ref("");
const error = ref("");
const notice = ref("");
const toast = ref<{ msg: string; action?: ToastAction } | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
const summary = ref({ products: 0, lowStock: 0, openOrders: 0, mcpCalls: 0 });
const auth = reactive({ name: "", email: "", password: "", storeName: "" });
const resetToken = ref(new URLSearchParams(location.search).get("reset") ?? "");

function setLocale(next: Locale): void {
  locale.value = next;
  localStorage.setItem("selpa-locale", next);
  document.documentElement.lang = localeTag[next];
}
function notify(msg: string, action?: ToastAction): void {
  if (toastTimer) clearTimeout(toastTimer);
  toast.value = { msg, action };
  toastTimer = setTimeout(() => { toast.value = null; }, action ? 5500 : 3200);
}
function runToastAction(): void {
  const action = toast.value?.action;
  toast.value = null;
  if (toastTimer) clearTimeout(toastTimer);
  action?.onClick();
}
async function loadSummary(): Promise<void> {
  try { summary.value = await api("/api/summary"); } catch { /* resumo é apoio */ }
}
async function enterPanel(): Promise<void> {
  view.value = "panel";
  await loadSummary();
}
onMounted(async () => {
  if (resetToken.value) { view.value = "reset"; return; }
  if (!localStorage.getItem("selpa-session")) return;
  try {
    const data = await api<{ owner: { name: string }; store: StoreInfo }>("/api/me");
    ownerName.value = data.owner.name; store.value = data.store;
    await enterPanel();
  } catch { localStorage.removeItem("selpa-session"); view.value = "landing"; }
});

async function submitAuth(): Promise<void> {
  error.value = "";
  try {
    const path = view.value === "register" ? "/api/auth/register" : "/api/auth/login";
    const data = await api<{ owner: { name: string }; store: StoreInfo }>(path, {
      method: "POST", body: JSON.stringify(auth),
    });
    ownerName.value = data.owner.name; store.value = data.store;
    localStorage.setItem("selpa-session", "1");
    await enterPanel();
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function submitForgot(): Promise<void> {
  error.value = ""; notice.value = "";
  try {
    const data = await api<{ message: string }>("/api/auth/forgot", {
      method: "POST", body: JSON.stringify({ email: auth.email }),
    });
    notice.value = data.message;
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function submitReset(): Promise<void> {
  error.value = "";
  try {
    await api("/api/auth/reset", { method: "POST", body: JSON.stringify({ token: resetToken.value, password: auth.password }) });
    history.replaceState(null, "", "/");
    view.value = "login";
    notify(t.value.save);
  } catch (err) { error.value = err instanceof Error ? err.message : ""; }
}
async function logout(): Promise<void> {
  await api("/api/auth/logout", { method: "POST", body: "{}" });
  store.value = null; localStorage.removeItem("selpa-session"); view.value = "landing";
}
function goTab(next: Tab): void { tab.value = next; void loadSummary(); }
function toggleLowStockAlert(): void {
  if (tab.value === "catalog" && catalogQuickFilter.value === "lowStock") {
    catalogQuickFilter.value = "all";
  } else {
    catalogQuickFilter.value = "lowStock";
    tab.value = "catalog";
    void loadSummary();
  }
}
function toggleOpenOrdersAlert(): void {
  if (tab.value === "orders" && ordersQuickFilter.value === "open") {
    ordersQuickFilter.value = "all";
  } else {
    ordersQuickFilter.value = "open";
    tab.value = "orders";
    void loadSummary();
  }
}

const demoShelf = [
  { name: "Café em grãos 500 g", sku: "CAF-500", cents: 4990, stock: 18, hue: "#0b6e8c" },
  { name: "Caneca de cerâmica", sku: "CAN-01", cents: 3500, stock: 7, hue: "#14665a" },
  { name: "Caderno pautado A5", sku: "CAD-A5", cents: 2790, stock: 2, hue: "#8f5c00" },
  { name: "Vela de baunilha", sku: "VEL-BA", cents: 4200, stock: 0, hue: "#a33b2e" },
];
function demoPhoto(_hue: string, name: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#f7f8fa"/><rect x="150" y="45" width="100" height="110" rx="4" fill="#ffffff" stroke="#e3e6ea"/><rect x="150" y="45" width="100" height="4" fill="#0f5f5c"/><text x="200" y="120" font-family="sans-serif" font-size="34" font-weight="600" fill="#5f6b7a" text-anchor="middle">${name.charAt(0)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const railTools = ["search_products", "get_product", "prepare_order", "confirm_order", "get_order"];
</script>

<template>
  <div v-if="view === 'landing'" class="landing">
    <header class="landing-top">
      <div class="logo"><span class="logo-mark">S</span> Selpa <small>{{ t.tagline }}</small></div>
      <div class="spacer" />
      <LangSwitch :locale="locale" @change="setLocale" />
      <button class="btn btn-vazado" @click="view = 'login'">{{ t.heroEnter }}</button>
    </header>

    <section class="hero">
      <h1>{{ t.heroTitle }}</h1>
      <p>{{ t.heroBody }}</p>
      <div class="hero-acoes">
        <button class="btn btn-claro" @click="view = 'register'">{{ t.heroCta }}</button>
      </div>
    </section>

    <section class="prateleira-wrap">
      <div class="prateleira-rotulo">{{ t.shelfLabel }} <span class="demo">{{ t.demoTag }}</span></div>
      <div class="prateleira">
        <article v-for="item in demoShelf" :key="item.sku" class="etiqueta">
          <img :src="demoPhoto(item.hue, item.name)" :alt="item.name" />
          <h3>{{ item.name }}</h3>
          <span class="estoque" :class="item.stock <= 0 ? 'erro' : item.stock <= 3 ? 'aviso' : 'ok'">
            {{ item.stock <= 0 ? t.outStock : `${item.stock} ${t.inStock}` }}
          </span>
          <div class="etiqueta-preco">
            <span class="sku">{{ item.sku }}</span>
            <strong class="preco num">{{ money(item.cents, "BRL", localeTag[locale]) }}</strong>
          </div>
        </article>
      </div>
    </section>

    <section class="trilho-demo">
      <div>
        <h2>{{ t.railTitle }}</h2>
        <p>{{ t.railBody }}</p>
      </div>
      <div class="trilho-linha">
        <span v-for="tool in railTools" :key="tool" class="ferramenta-tag">{{ tool }}<small>MCP</small></span>
      </div>
    </section>

    <section class="como">
      <h2>{{ t.howTitle }}</h2>
      <div class="como-grade">
        <div class="como-item"><span class="passo">1</span><h3>{{ t.how1t }}</h3><p>{{ t.how1 }}</p></div>
        <div class="como-item"><span class="passo">2</span><h3>{{ t.how2t }}</h3><p>{{ t.how2 }}</p></div>
        <div class="como-item"><span class="passo">3</span><h3>{{ t.how3t }}</h3><p>{{ t.how3 }}</p></div>
      </div>
      <div class="preco-faixa">
        <h2>{{ t.pricingTitle }}</h2>
        <p>{{ t.pricingBody }}</p>
        <button class="btn btn-claro" @click="view = 'register'">{{ t.heroCta }}</button>
      </div>
    </section>
  </div>

  <div v-else-if="view !== 'panel'" class="auth">
    <div class="auth-caixa">
      <div class="logo"><span class="logo-mark">S</span> Selpa</div>
      <h1>{{ view === "register" ? t.register : view === "forgot" ? t.forgot : view === "reset" ? t.resetTitle : t.login }}</h1>
      <div v-if="error" class="erro-box" role="alert">{{ error }}</div>
      <div v-if="notice" class="popover" role="status">{{ notice }}</div>
      <form @submit.prevent="view === 'forgot' ? submitForgot() : view === 'reset' ? submitReset() : submitAuth()">
        <label v-if="view === 'register'" class="campo"><span>{{ t.name }}</span><input v-model="auth.name" type="text" autocomplete="name" required /></label>
        <label v-if="view === 'register'" class="campo"><span>{{ t.storeName }}</span><input v-model="auth.storeName" type="text" required /></label>
        <label v-if="view !== 'reset'" class="campo"><span>{{ t.email }}</span><input v-model="auth.email" type="email" autocomplete="email" required /></label>
        <label v-if="view !== 'forgot'" class="campo"><span>{{ view === "reset" ? t.newPassword : t.password }}</span>
          <input v-model="auth.password" type="password" :autocomplete="view === 'login' ? 'current-password' : 'new-password'" required /></label>
        <button class="btn btn-acao" style="width:100%" type="submit">
          {{ view === "register" ? t.register : view === "forgot" ? t.forgotSend : view === "reset" ? t.resetSave : t.login }}
        </button>
      </form>
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:16px">
        <button v-if="view === 'login'" class="btn btn-vazado btn-pequeno" @click="view = 'register'">{{ t.register }}</button>
        <button v-if="view === 'login'" class="btn btn-vazado btn-pequeno" @click="view = 'forgot'">{{ t.forgot }}</button>
        <button class="btn btn-vazado btn-pequeno" @click="view = 'landing'">{{ t.back }}</button>
      </div>
    </div>
  </div>

  <div v-else-if="store" class="painel">
    <nav class="trilho" :aria-label="t.mcpTitle">
      <span class="logo-mark">S</span>
      <button :aria-current="tab === 'catalog' ? 'page' : undefined" @click="goTab('catalog')">{{ t.navCatalog }}</button>
      <button :aria-current="tab === 'orders' ? 'page' : undefined" @click="goTab('orders')">{{ t.navOrders }}</button>
      <button :aria-current="tab === 'mcp' ? 'page' : undefined" @click="goTab('mcp')">{{ t.navMcp }}</button>
      <button :aria-current="tab === 'store' ? 'page' : undefined" @click="goTab('store')">{{ t.navStore }}</button>
      <div class="spacer" />
      <button @click="logout">{{ t.logout }}</button>
    </nav>
    <main class="conteudo">
      <div class="topo">
        <div class="loja-chip">
          <img v-if="store.logo" :src="store.logo" :alt="store.name" />
          <span>{{ store.name }}</span>
        </div>
        <div class="spacer" />
        <span style="color:var(--ink-2)">{{ ownerName }}</span>
        <LangSwitch :locale="locale" @change="setLocale" />
      </div>
      <div class="resumo">
        <div class="resumo-alertas">
          <button
            v-if="summary.lowStock > 0"
            type="button"
            class="alerta-kpi aviso"
            :aria-pressed="tab === 'catalog' && catalogQuickFilter === 'lowStock'"
            @click="toggleLowStockAlert"
          >
            <strong class="num">{{ summary.lowStock }}</strong>
            <span>{{ t.summaryLow }}</span>
          </button>
          <button
            v-if="summary.openOrders > 0"
            type="button"
            class="alerta-kpi info"
            :aria-pressed="tab === 'orders' && ordersQuickFilter === 'open'"
            @click="toggleOpenOrdersAlert"
          >
            <strong class="num">{{ summary.openOrders }}</strong>
            <span>{{ t.summaryOrders }}</span>
          </button>
        </div>
        <span class="resumo-discreto num">
          {{ summary.products }} {{ t.summaryProducts }} · {{ summary.mcpCalls }} {{ t.summaryCalls }}
        </span>
      </div>
      <PanelCatalog
        v-if="tab === 'catalog'"
        :t="t"
        :locale="locale"
        :store="store"
        :notify="notify"
        :quick-filter="catalogQuickFilter"
        @update:quick-filter="catalogQuickFilter = $event"
        @changed="loadSummary"
      />
      <PanelOrders
        v-else-if="tab === 'orders'"
        :t="t"
        :locale="locale"
        :store="store"
        :notify="notify"
        :quick-filter="ordersQuickFilter"
        @update:quick-filter="ordersQuickFilter = $event"
        @changed="loadSummary"
      />
      <PanelMcp v-else-if="tab === 'mcp'" :t="t" :locale="locale" :notify="notify" @changed="loadSummary" />
      <PanelStore v-else :t="t" :store="store" :notify="notify" @saved="store = $event" />
    </main>
  </div>
  <div v-if="toast" class="toast" role="status">
    <span>{{ toast.msg }}</span>
    <button v-if="toast.action" type="button" class="toast-acao" @click="runToastAction">{{ toast.action.label }}</button>
  </div>
</template>
