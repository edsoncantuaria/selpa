<script setup lang="ts">
import { computed, ref } from "vue";
import { ArrowRight, BadgeCheck, ClipboardList, Receipt, RotateCcw, Search } from "lucide-vue-next";
import { money } from "../api";
import { localeTag, type Locale, type Messages } from "../i18n";
import LangSwitch from "./LangSwitch.vue";
import SelpaIcon from "./SelpaIcon.vue";
import fotoCafe from "../assets/produtos/cafe.jpg";
import fotoCaneca from "../assets/produtos/caneca.jpg";
import fotoMel from "../assets/produtos/mel.jpg";
import "../landing.css";

const props = defineProps<{ t: Messages; locale: Locale }>();
const emit = defineEmits<{ abrir: [view: "login" | "register"]; setLocale: [locale: Locale] }>();

type Step = "searched" | "prepared" | "confirmed" | "repeated";

interface DemoProduct { sku: string; cents: number; stock: number; photo: string }
const photoCredits = ["A_bag_of_coffee_J1.jpg", "Antisky_ceramic_mug.jpg", "Dipper_stick_and_honey_in_a_jar.jpg"];
const demoProducts: DemoProduct[] = [
  { sku: "CAF-500", cents: 4990, stock: 18, photo: fotoCafe },
  { sku: "CAN-01", cents: 3500, stock: 7, photo: fotoCaneca },
  { sku: "MEL-300", cents: 3890, stock: 12, photo: fotoMel },
  { sku: "CAD-A5", cents: 2790, stock: 2, photo: "" },
];
const productNames: Record<Locale, string[]> = {
  en: ["Coffee beans 500 g", "Ceramic mug", "Wild honey 300 g", "A5 ruled notebook"],
  pt: ["Café em grãos 500 g", "Caneca de cerâmica", "Mel silvestre 300 g", "Caderno pautado A5"],
  es: ["Café en granos 500 g", "Taza de cerámica", "Miel silvestre 300 g", "Cuaderno rayado A5"],
};
const LOG_KEYS: Record<Step, keyof Messages> = {
  searched: "demoLogSearch",
  prepared: "demoLogPrepare",
  confirmed: "demoLogConfirm",
  repeated: "demoLogRepeat",
};

const step = ref<Step>("searched");
const token = "cfm_7f3a9c21";
const orderCode = "#1042";
const orderTotal = demoProducts[0].cents + demoProducts[1].cents;

const log = computed(() => props.t[LOG_KEYS[step.value]]);
const statusText = computed(() => {
  if (step.value === "searched") return props.t.proofOrderPending;
  if (step.value === "prepared") return props.t.demoStatusPrepared;
  if (step.value === "confirmed") return props.t.demoStatusCreated;
  return props.t.demoStatusRepeated;
});
const statusClass = computed(() => (step.value === "searched" ? "neutro" : step.value === "prepared" ? "aviso" : "ok"));
const hasSlip = computed(() => step.value !== "searched");

function productName(index: number): string {
  return productNames[props.locale][index] ?? demoProducts[index]?.sku ?? "";
}
function price(cents: number): string {
  return money(cents, "BRL", localeTag[props.locale]);
}
function stockClass(stock: number): string {
  return stock <= 0 ? "erro" : stock <= 3 ? "aviso" : "ok";
}
function stockLabel(stock: number): string {
  return stock <= 0 ? props.t.outStock : `${stock} ${props.t.inStock}`;
}
function run(action: "search" | "prepare" | "confirm" | "repeat"): void {
  if (action === "search") { step.value = "searched"; return; }
  if (action === "prepare") {
    if (step.value === "confirmed" || step.value === "repeated") return;
    step.value = "prepared";
    return;
  }
  if (action === "confirm") {
    if (step.value !== "prepared") return;
    step.value = "confirmed";
    return;
  }
  if (step.value === "confirmed" || step.value === "repeated") step.value = "repeated";
}
</script>

<template>
  <div class="landing">
    <header class="land-top">
      <div class="land-brand">
        <SelpaIcon :size="30" />
        <div>
          <strong>Selpa</strong>
          <small>{{ t.tagline }}</small>
        </div>
      </div>
      <div class="spacer" />
      <LangSwitch :locale="locale" @change="emit('setLocale', $event)" />
      <button type="button" class="btn btn-texto" @click="emit('abrir', 'login')">{{ t.heroEnter }}</button>
    </header>

    <main>
      <section class="land-hero">
        <p class="land-eyebrow">
          <span class="land-square" aria-hidden="true"></span>
          {{ t.heroEyebrow }}
        </p>
        <h1>{{ t.heroTitle }}</h1>
        <div class="land-hero-base">
          <p class="land-hero-body">{{ t.heroBody }}</p>
          <div class="land-hero-cta">
            <button type="button" class="btn btn-acao btn-grande" @click="emit('abrir', 'register')">
              {{ t.heroCta }} <ArrowRight :size="16" aria-hidden="true" />
            </button>
            <span class="land-cta-note">{{ t.footerNote }}</span>
          </div>
        </div>
      </section>

      <section class="land-proof-wrap" aria-label="Selpa">
        <div class="land-proof-head">
          <span class="land-proof-label">{{ t.proofLabel }}</span>
          <p>{{ t.proofIntro }}</p>
        </div>

        <div class="sheet proof-sheet">
          <div class="proof-toolbar">
            <div class="proof-steps" role="group" aria-label="MCP">
              <button type="button" class="tool-btn" @click="run('search')">
                <Search :size="13" aria-hidden="true" />
                <span>{{ t.demoBtnSearch }}</span>
                <code>search_products</code>
              </button>
              <button type="button" class="tool-btn" :disabled="step === 'confirmed' || step === 'repeated'" @click="run('prepare')">
                <ClipboardList :size="13" aria-hidden="true" />
                <span>{{ t.demoBtnPrepare }}</span>
                <code>prepare_order</code>
              </button>
              <button type="button" class="tool-btn" :disabled="step !== 'prepared'" @click="run('confirm')">
                <BadgeCheck :size="13" aria-hidden="true" />
                <span>{{ t.demoBtnConfirm }}</span>
                <code>confirm_order</code>
              </button>
              <button type="button" class="tool-btn" :disabled="step !== 'confirmed' && step !== 'repeated'" @click="run('repeat')">
                <RotateCcw :size="13" aria-hidden="true" />
                <span>{{ t.demoBtnRepeat }}</span>
                <code>confirm_order</code>
              </button>
            </div>
            <p class="proof-log" aria-live="polite">{{ log }}</p>
          </div>

          <div class="proof-body">
            <div class="proof-catalog">
              <div class="proof-col-head">
                <span>{{ t.catalogTitle }} · Loja da Lia</span>
                <span>{{ t.stock }}</span>
              </div>
              <ul class="proof-list">
                <li v-for="(product, index) in demoProducts" :key="product.sku" class="proof-row">
                  <img v-if="product.photo" :src="product.photo" :alt="productName(index)" width="42" height="42" />
                  <span v-else class="proof-thumb" aria-hidden="true">{{ productName(index).slice(0, 2).toUpperCase() }}</span>
                  <div class="proof-prod">
                    <strong>{{ productName(index) }}</strong>
                    <code>{{ product.sku }}</code>
                  </div>
                  <div class="proof-prod-val">
                    <strong class="num">{{ price(product.cents) }}</strong>
                    <span class="estoque" :class="stockClass(product.stock)">{{ stockLabel(product.stock) }}</span>
                  </div>
                </li>
              </ul>
            </div>

            <aside class="proof-slip" aria-label="MCP">
              <div class="proof-slip-head">
                <span class="proof-kicker">{{ t.demoOrderLabel }} {{ orderCode }} · {{ t.proofClient }} Marina Duarte</span>
                <span class="selo" :class="statusClass">{{ statusText }}</span>
              </div>
              <Transition name="panel" mode="out-in">
                <div :key="step" class="proof-slip-body">
                  <div v-if="!hasSlip" class="slip-empty">
                    <Receipt :size="22" aria-hidden="true" />
                    <p>{{ t.proofOrderPending }}</p>
                    <span>{{ t.demoHint }}</span>
                  </div>
                  <template v-else>
                    <div class="slip-line">
                      <span>1× {{ productName(0) }}</span>
                      <strong class="num">{{ price(demoProducts[0].cents) }}</strong>
                    </div>
                    <div class="slip-line">
                      <span>1× {{ productName(1) }}</span>
                      <strong class="num">{{ price(demoProducts[1].cents) }}</strong>
                    </div>
                    <div class="slip-line slip-total">
                      <span>{{ t.total }}</span>
                      <strong class="num">{{ price(orderTotal) }}</strong>
                    </div>
                    <div class="slip-token">
                      <span>{{ t.demoCodeLabel }}</span>
                      <code>{{ token }}</code>
                    </div>
                    <div v-if="step === 'prepared'" class="slip-status-line">
                      <span class="selo aviso">{{ t.demoStatusPrepared }}</span>
                    </div>
                    <div v-if="step === 'confirmed' || step === 'repeated'" class="slip-status-line">
                      <span class="selo ok">
                        <BadgeCheck :size="13" aria-hidden="true" />
                        {{ step === "confirmed" ? t.proofOrderCreated : t.proofAlreadyCreated }}
                      </span>
                      <strong class="num">{{ t.demoOrderLabel }} {{ orderCode }}</strong>
                    </div>
                  </template>
                </div>
              </Transition>
            </aside>
          </div>
        </div>
      </section>

      <section class="land-how">
        <h2>{{ t.howTitle }}</h2>
        <ul class="land-how-list">
          <li>
            <span class="how-marker" aria-hidden="true"></span>
            <div>
              <h3>{{ t.how1t }}</h3>
              <p>{{ t.how1 }}</p>
            </div>
          </li>
          <li>
            <span class="how-marker" aria-hidden="true"></span>
            <div>
              <h3>{{ t.how2t }}</h3>
              <p>{{ t.how2 }}</p>
            </div>
          </li>
          <li>
            <span class="how-marker" aria-hidden="true"></span>
            <div>
              <h3>{{ t.how3t }}</h3>
              <p>{{ t.how3 }}</p>
            </div>
          </li>
        </ul>
      </section>

      <section class="land-closing">
        <h2>{{ t.closingTitle }}</h2>
        <p>{{ t.closingBody }}</p>
        <button type="button" class="btn btn-vazado btn-grande" @click="emit('abrir', 'register')">
          {{ t.closingCta }} <ArrowRight :size="16" aria-hidden="true" />
        </button>
      </section>
    </main>

    <footer class="land-foot">
      <div class="land-foot-brand">
        <SelpaIcon :size="22" />
        <span>{{ t.footerNote }}</span>
      </div>
      <p class="land-credit">
        {{ t.demoPhotoCredit }}
        <a v-for="(credit, index) in photoCredits" :key="credit" :href="`https://commons.wikimedia.org/wiki/File:${credit}`" target="_blank" rel="noreferrer">[{{ index + 1 }}]</a>
      </p>
    </footer>
  </div>
</template>
