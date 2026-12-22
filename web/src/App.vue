<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { Check, ChevronDown, ClipboardList, LogOut, Package, Plug, Plus, Search, Settings } from "lucide-vue-next";
import { api, money, type Order, type Product, type StoreInfo, type ToastAction } from "./api";
import { localeTag, messages, type Locale } from "./i18n";
import { orderStatusLabel } from "./labels";
import Landing from "./components/Landing.vue";
import PanelCatalog, { type CatalogView } from "./components/PanelCatalog.vue";
import PanelOrders, { type OrdersView } from "./components/PanelOrders.vue";
import PanelMcp, { type McpSub } from "./components/PanelMcp.vue";
import PanelStore, { type StoreSub } from "./components/PanelStore.vue";
import LangSwitch from "./components/LangSwitch.vue";
import SelpaIcon from "./components/SelpaIcon.vue";
import AuthScreen from "./components/AuthScreen.vue";
import SearchPalette from "./components/SearchPalette.vue";

type View = "landing" | "login" | "register" | "forgot" | "reset" | "panel";
type Area = "catalog" | "orders" | "mcp" | "store";

const areaIcons = { catalog: Package, orders: ClipboardList, mcp: Plug, store: Settings } as const;
const locales: Locale[] = ["en", "pt", "es"];

const storedLocale = localStorage.getItem("selpa-locale") as Locale | null;
const locale = ref<Locale>(storedLocale && locales.includes(storedLocale) ? storedLocale : "en");
const t = computed(() => messages[locale.value]);
const view = ref<View>("landing");
const area = ref<Area>("catalog");
const catalogView = ref<CatalogView>("all");
const ordersView = ref<OrdersView>("all");
const mcpSub = ref<McpSub>("keys");
const storeSub = ref<StoreSub>("profile");
const catalogSearch = ref("");
const ordersSearch = ref("");
const store = ref<StoreInfo | null>(null);
const ownerName = ref("");
const toast = ref<{ msg: string; action?: ToastAction } | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
const summary = ref({ products: 0, lowStock: 0, openOrders: 0, mcpCalls: 0 });
const resetToken = ref(new URLSearchParams(location.search).get("reset") ?? "");
const userMenuOpen = ref(false);
const searchOpen = ref(false);
const searchProductsList = ref<Product[]>([]);
const searchOrdersList = ref<Order[]>([]);
const catalogRef = ref<{ openNew: () => void } | null>(null);
const ordersRef = ref<{ openNew: () => void } | null>(null);
const mcpRef = ref<{ openForm: () => void } | null>(null);
const storeRef = ref<{ save: () => Promise<void> } | null>(null);

const areas = computed<{ id: Area; label: string }[]>(() => [
  { id: "catalog", label: t.value.navCatalog },
  { id: "orders", label: t.value.navOrders },
  { id: "mcp", label: t.value.navMcp },
  { id: "store", label: t.value.navStore },
]);
const ownerInitials = computed(() => {
  const parts = ownerName.value.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "S").slice(0, 2);
});
const areaTitle = computed(() => {
  if (area.value === "catalog") return t.value.catalogTitle;
  if (area.value === "orders") return t.value.ordersTitle;
  if (area.value === "mcp") return t.value.mcpTitle;
  return t.value.storeTitle;
});
const areaSub = computed(() => {
  if (area.value === "catalog") return t.value.catalogSub;
  if (area.value === "orders") return t.value.ordersSub;
  if (area.value === "mcp") return t.value.mcpSub;
  return t.value.storeSub;
});

interface SubItem { id: string; label: string; active: boolean; select: () => void }
const currentSubnav = computed<SubItem[]>(() => {
  if (area.value === "catalog") {
    return [
      { id: "all", label: t.value.subCatalogAll, active: catalogView.value === "all", select: () => { catalogView.value = "all"; } },
      { id: "low", label: t.value.subCatalogLow, active: catalogView.value === "low", select: () => { catalogView.value = "low"; } },
      { id: "out", label: t.value.subCatalogOut, active: catalogView.value === "out", select: () => { catalogView.value = "out"; } },
      { id: "inactive", label: t.value.subCatalogInactive, active: catalogView.value === "inactive", select: () => { catalogView.value = "inactive"; } },
    ];
  }
  if (area.value === "orders") {
    return [
      { id: "all", label: t.value.subOrdersAll, active: ordersView.value === "all", select: () => { ordersView.value = "all"; } },
      { id: "open", label: t.value.subOrdersOpen, active: ordersView.value === "open", select: () => { ordersView.value = "open"; } },
      { id: "delivered", label: t.value.subOrdersDelivered, active: ordersView.value === "delivered", select: () => { ordersView.value = "delivered"; } },
      { id: "cancelled", label: t.value.subOrdersCancelled, active: ordersView.value === "cancelled", select: () => { ordersView.value = "cancelled"; } },
    ];
  }
  if (area.value === "mcp") {
    return [
      { id: "keys", label: t.value.subMcpKeys, active: mcpSub.value === "keys", select: () => { mcpSub.value = "keys"; } },
      { id: "catalog", label: t.value.subMcpCatalog, active: mcpSub.value === "catalog", select: () => { mcpSub.value = "catalog"; } },
      { id: "audit", label: t.value.subMcpAudit, active: mcpSub.value === "audit", select: () => { mcpSub.value = "audit"; } },
    ];
  }
  return [
    { id: "profile", label: t.value.subStoreProfile, active: storeSub.value === "profile", select: () => { storeSub.value = "profile"; } },
    { id: "integrations", label: t.value.subStoreIntegrations, active: storeSub.value === "integrations", select: () => { storeSub.value = "integrations"; } },
  ];
});
const primaryCta = computed<{ label: string; run: () => void } | null>(() => {
  if (area.value === "catalog") return { label: t.value.addProduct, run: () => catalogRef.value?.openNew() };
  if (area.value === "orders") return { label: t.value.newOrder, run: () => ordersRef.value?.openNew() };
  if (area.value === "mcp") return { label: t.value.newKey, run: () => mcpRef.value?.openForm() };
  if (storeSub.value === "profile") return { label: t.value.saveStore, run: () => void storeRef.value?.save() };
  return null;
});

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
async function loadSearchIndex(): Promise<void> {
  try {
    const [p, o] = await Promise.all([
      api<{ products: Product[] }>("/api/products"),
      api<{ orders: Order[] }>("/api/orders"),
    ]);
    searchProductsList.value = p.products;
    searchOrdersList.value = o.orders;
  } catch { /* índice de busca é apoio */ }
}
function onChanged(): void {
  void loadSummary();
  void loadSearchIndex();
}
async function enterPanel(): Promise<void> {
  view.value = "panel";
  await Promise.all([loadSummary(), loadSearchIndex()]);
}
onMounted(async () => {
  document.documentElement.lang = localeTag[locale.value];
  window.addEventListener("keydown", onGlobalKey);
  if (resetToken.value) { view.value = "reset"; return; }
  if (!localStorage.getItem("selpa-session")) return;
  try {
    const data = await api<{ owner: { name: string }; store: StoreInfo }>("/api/me");
    ownerName.value = data.owner.name; store.value = data.store;
    await enterPanel();
  } catch { localStorage.removeItem("selpa-session"); view.value = "landing"; }
});
onUnmounted(() => window.removeEventListener("keydown", onGlobalKey));

function onGlobalKey(event: KeyboardEvent): void {
  if (view.value !== "panel" || event.altKey || document.querySelector('[aria-modal="true"]')) return;
  const target = event.target as HTMLElement | null;
  const typing = Boolean(target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable));
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openSearch();
    return;
  }
  if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    openSearch();
  }
}
function openSearch(): void {
  searchOpen.value = true;
}
function closeSearch(): void {
  searchOpen.value = false;
}

function openAuth(next: View): void {
  view.value = next;
}
async function onEntered(data: { owner: { name: string }; store: StoreInfo }): Promise<void> {
  ownerName.value = data.owner.name; store.value = data.store;
  localStorage.setItem("selpa-session", "1");
  await enterPanel();
}
function onResetDone(): void {
  history.replaceState(null, "", "/");
  view.value = "login";
  notify(t.value.resetDone);
}
async function logout(): Promise<void> {
  userMenuOpen.value = false;
  try { await api("/api/auth/logout", { method: "POST", body: "{}" }); } catch { /* sessão local encerrada de todo modo */ }
  store.value = null; localStorage.removeItem("selpa-session"); view.value = "landing";
}
function goArea(next: Area): void {
  area.value = next;
  userMenuOpen.value = false;
  void loadSummary();
}
function openStoreFromMenu(): void {
  area.value = "store";
  storeSub.value = "profile";
  userMenuOpen.value = false;
}
function runCta(): void {
  primaryCta.value?.run();
}
function toggleLowStockAlert(): void {
  if (area.value === "catalog" && catalogView.value === "low") {
    catalogView.value = "all";
  } else {
    catalogView.value = "low";
    area.value = "catalog";
    void loadSummary();
  }
}
function toggleOpenOrdersAlert(): void {
  if (area.value === "orders" && ordersView.value === "open") {
    ordersView.value = "all";
  } else {
    ordersView.value = "open";
    area.value = "orders";
    void loadSummary();
  }
}
const statusLabel = (status: string): string => orderStatusLabel(t.value, status);
function selectArea(next: Area): void {
  area.value = next;
  closeSearch();
  void loadSummary();
}
function selectProduct(product: Product): void {
  catalogSearch.value = product.sku;
  catalogView.value = "all";
  area.value = "catalog";
  closeSearch();
  void loadSummary();
}
function selectOrder(order: Order): void {
  ordersSearch.value = order.code;
  ordersView.value = "all";
  area.value = "orders";
  closeSearch();
  void loadSummary();
}
function formatMoney(cents: number): string {
  return money(cents, store.value?.currency ?? "BRL", localeTag[locale.value]);
}
</script>

<template>
  <Landing
    v-if="view === 'landing'"
    :t="t"
    :locale="locale"
    @abrir="openAuth"
    @set-locale="setLocale"
  />

  <AuthScreen
    v-else-if="view !== 'panel'"
    :view="view"
    :t="t"
    :locale="locale"
    :reset-token="resetToken"
    @open="view = $event"
    @back="view = 'landing'"
    @set-locale="setLocale"
    @entered="onEntered"
    @reset-done="onResetDone"
  />

  <div v-else-if="store" class="painel">
    <header class="topbar">
      <button type="button" class="marca-propria" @click="goArea('catalog')">
        <SelpaIcon :size="28" />
        <span class="marca-texto"><strong>Selpa</strong><small>{{ store.name }}</small></span>
      </button>
      <nav class="nav-grupos" aria-label="Selpa">
        <button
          v-for="item in areas"
          :key="item.id"
          type="button"
          class="nav-grupo-botao"
          :aria-current="area === item.id ? 'page' : undefined"
          @click="goArea(item.id)"
        >
          <component :is="areaIcons[item.id]" :size="16" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </button>
      </nav>
      <div class="topbar-acoes">
        <button type="button" class="busca-global-btn" :aria-label="t.searchOpen" @click="openSearch()">
          <Search :size="15" aria-hidden="true" />
          <span class="busca-rotulo">{{ t.searchButton }}</span>
          <kbd>/</kbd>
        </button>
        <LangSwitch :locale="locale" @change="setLocale" />
        <div class="usuario-wrap">
          <button
            type="button"
            class="usuario-botao"
            aria-haspopup="menu"
            :aria-expanded="userMenuOpen"
            :aria-label="t.accountMenu"
            @click.stop="userMenuOpen = !userMenuOpen"
          >
            <span class="avatar" aria-hidden="true">{{ ownerInitials }}</span>
            <span class="usuario-nome">{{ ownerName }}</span>
            <ChevronDown :size="14" class="seta" :class="{ aberta: userMenuOpen }" aria-hidden="true" />
          </button>
          <div v-if="userMenuOpen" class="menu-fundo" aria-hidden="true" @click.stop="userMenuOpen = false" />
          <Transition name="origin">
            <div v-if="userMenuOpen" class="user-lista" role="menu" :aria-label="t.accountMenu" @click.stop>
              <div class="user-cab">
                <small>{{ t.signedInAs }}</small>
                <strong>{{ ownerName }}</strong>
                <span>{{ store.name }}</span>
              </div>
              <button type="button" role="menuitem" @click="openStoreFromMenu">
                <Settings :size="15" aria-hidden="true" /> {{ t.navStore }}
              </button>
              <button type="button" role="menuitem" class="perigo" @click="logout">
                <LogOut :size="15" aria-hidden="true" /> {{ t.logout }}
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </header>

    <div class="barra-contexto">
      <nav class="subnav" :aria-label="areaTitle">
        <button
          v-for="sub in currentSubnav"
          :key="sub.id"
          type="button"
          :aria-current="sub.active ? 'page' : undefined"
          @click="sub.select()"
        >
          {{ sub.label }}
        </button>
      </nav>
      <div v-if="primaryCta" class="cta-contexto">
        <button type="button" class="btn btn-acao" @click="runCta">
          <component :is="area === 'store' ? Check : Plus" :size="15" aria-hidden="true" /> {{ primaryCta.label }}
        </button>
      </div>
    </div>

    <main class="conteudo">
      <header class="area-topo">
        <h1>{{ areaTitle }}</h1>
        <p class="sub">{{ areaSub }}</p>
      </header>

      <div class="resumo">
        <div class="resumo-alertas">
          <button
            v-if="summary.lowStock > 0"
            type="button"
            class="alerta-kpi aviso"
            :aria-pressed="area === 'catalog' && catalogView === 'low'"
            @click="toggleLowStockAlert"
          >
            <strong class="num">{{ summary.lowStock }}</strong>
            <span>{{ t.summaryLow }}</span>
          </button>
          <button
            v-if="summary.openOrders > 0"
            type="button"
            class="alerta-kpi info"
            :aria-pressed="area === 'orders' && ordersView === 'open'"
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
        v-if="area === 'catalog'"
        ref="catalogRef"
        :t="t"
        :locale="locale"
        :store="store"
        :notify="notify"
        :view="catalogView"
        :search="catalogSearch"
        @update:search="catalogSearch = $event"
        @update:view="catalogView = $event"
        @changed="onChanged"
      />
      <PanelOrders
        v-else-if="area === 'orders'"
        ref="ordersRef"
        :t="t"
        :locale="locale"
        :store="store"
        :notify="notify"
        :view="ordersView"
        :search="ordersSearch"
        @update:search="ordersSearch = $event"
        @update:view="ordersView = $event"
        @changed="onChanged"
      />
      <PanelMcp
        v-else-if="area === 'mcp'"
        ref="mcpRef"
        :t="t"
        :locale="locale"
        :notify="notify"
        :sub="mcpSub"
        @changed="onChanged"
      />
      <PanelStore
        v-else
        ref="storeRef"
        :t="t"
        :store="store"
        :notify="notify"
        :sub="storeSub"
        @saved="store = $event"
      />
    </main>

    <nav class="nav-inferior" aria-label="Selpa">
      <button
        v-for="item in areas"
        :key="item.id"
        type="button"
        :aria-current="area === item.id ? 'page' : undefined"
        @click="goArea(item.id)"
      >
        <component :is="areaIcons[item.id]" :size="19" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </button>
    </nav>
  </div>

  <SearchPalette
    v-if="searchOpen"
    :t="t"
    :areas="areas"
    :icons="areaIcons"
    :products="searchProductsList"
    :orders="searchOrdersList"
    :format-money="formatMoney"
    :status-label="statusLabel"
    @area="selectArea"
    @product="selectProduct"
    @order="selectOrder"
    @close="closeSearch"
  />

  <div v-if="toast" class="toast" role="status">
    <span>{{ toast.msg }}</span>
    <button v-if="toast.action" type="button" class="toast-acao" @click="runToastAction">{{ toast.action.label }}</button>
  </div>
</template>
