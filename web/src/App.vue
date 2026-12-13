<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { api, type StoreInfo, type ToastAction } from "./api";
import { messages, localeTag, type Locale } from "./i18n";
import Landing from "./components/Landing.vue";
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
</script>

<template>
  <Landing
    v-if="view === 'landing'"
    :t="t"
    :locale="locale"
    @abrir="view = $event"
    @set-locale="setLocale"
  />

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
      <button :aria-current="tab === 'catalog' ? 'page' : undefined" @click="goTab('catalog')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18" /><path d="M3 12h18" /><path d="M3 19h18" /><rect x="6" y="7" width="6" height="4.5" rx="1" /><rect x="14" y="14.5" width="5" height="4.5" rx="1" /></svg>
        <span>{{ t.navCatalog }}</span>
      </button>
      <button :aria-current="tab === 'orders' ? 'page' : undefined" @click="goTab('orders')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></svg>
        <span>{{ t.navOrders }}</span>
      </button>
      <button :aria-current="tab === 'mcp' ? 'page' : undefined" @click="goTab('mcp')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v4M15 3v4" /><path d="M7 7h10v4a5 5 0 0 1-10 0z" /><path d="M12 16v5" /></svg>
        <span>{{ t.navMcp }}</span>
      </button>
      <button :aria-current="tab === 'store' ? 'page' : undefined" @click="goTab('store')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9 5.5 4h13L20 9" /><path d="M4.5 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0" /><path d="M5.5 11.5V20h13v-8.5" /><path d="M10 20v-5h4v5" /></svg>
        <span>{{ t.navStore }}</span>
      </button>
      <div class="spacer" />
      <button @click="logout">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
        <span>{{ t.logout }}</span>
      </button>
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
