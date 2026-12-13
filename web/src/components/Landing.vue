<script setup lang="ts">
import { computed, ref } from "vue";
import { money } from "../api";
import { localeTag, type Locale, type Messages } from "../i18n";
import LangSwitch from "./LangSwitch.vue";
import "../landing.css";

const props = defineProps<{ t: Messages; locale: Locale }>();
const emit = defineEmits<{ abrir: [view: "login" | "register"]; setLocale: [locale: Locale] }>();

type Etiqueta = { name: string; sku: string; cents: number; stock: number };
const demoShelf: Etiqueta[] = [
  { name: "Café em grãos 500 g", sku: "CAF-500", cents: 4990, stock: 18 },
  { name: "Caneca de cerâmica", sku: "CAN-01", cents: 3500, stock: 7 },
  { name: "Caderno pautado A5", sku: "CAD-A5", cents: 2790, stock: 2 },
  { name: "Vela de baunilha", sku: "VEL-BA", cents: 4200, stock: 0 },
];
function demoPhoto(name: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#f7f8fa"/><rect x="150" y="45" width="100" height="110" rx="4" fill="#ffffff" stroke="#e3e6ea"/><rect x="150" y="45" width="100" height="4" fill="#0b6e8c"/><text x="200" y="120" font-family="sans-serif" font-size="34" font-weight="600" fill="#48626e" text-anchor="middle">${name.charAt(0)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const railTools = ["search_products", "get_product", "prepare_order", "confirm_order", "get_order"] as const;
type Ferramenta = (typeof railTools)[number];
type DemoMsg =
  | "demoLogInicio" | "demoLogBusca" | "demoLogLido" | "demoLogPrep" | "demoLogConfirmar"
  | "demoLogConfSemPrep" | "demoLogConfirmado" | "demoLogIdem" | "demoLogGet" | "demoLogGetAntes";

const epoca = ref(0);
const acesa = ref<string | null>(null);
const deslizando = ref<string[]>([]);
const leitura = ref<Etiqueta | null>(null);
const pedido = ref<{ cliente: string; itens: { sku: string; nome: string; qtd: number; cents: number }[]; totalCents: number; token: string } | null>(null);
const pedidoId = ref<string | null>(null);
const pedindoConfirmacao = ref(false);
const idempotente = ref(false);
const logKey = ref<DemoMsg>("demoLogInicio");
const log = computed(() => props.t[logKey.value]);

function rodar(ferramenta: Ferramenta): void {
  epoca.value++;
  idempotente.value = false;
  if (ferramenta === "search_products") {
    acesa.value = demoShelf[0].sku; leitura.value = null; deslizando.value = [];
    logKey.value = "demoLogBusca";
  } else if (ferramenta === "get_product") {
    acesa.value = demoShelf[0].sku; leitura.value = demoShelf[0]; deslizando.value = [];
    logKey.value = "demoLogLido";
  } else if (ferramenta === "prepare_order") {
    acesa.value = demoShelf[0].sku; leitura.value = null; pedidoId.value = null;
    pedindoConfirmacao.value = true;
    deslizando.value = [demoShelf[0].sku, demoShelf[1].sku];
    pedido.value = {
      cliente: "Marina Duarte",
      itens: [
        { sku: demoShelf[0].sku, nome: demoShelf[0].name, qtd: 1, cents: demoShelf[0].cents },
        { sku: demoShelf[1].sku, nome: demoShelf[1].name, qtd: 1, cents: demoShelf[1].cents },
      ],
      totalCents: demoShelf[0].cents + demoShelf[1].cents,
      token: "cfm-demo-4f8a",
    };
    logKey.value = "demoLogPrep";
  } else if (ferramenta === "confirm_order") {
    if (!pedido.value) { logKey.value = "demoLogConfSemPrep"; return; }
    if (pedidoId.value) { idempotente.value = true; logKey.value = "demoLogIdem"; return; }
    pedindoConfirmacao.value = true;
    logKey.value = "demoLogConfirmar";
  } else if (ferramenta === "get_order") {
    logKey.value = pedidoId.value ? "demoLogGet" : "demoLogGetAntes";
  }
}
function confirmar(): void {
  pedidoId.value = "PD-1042";
  pedindoConfirmacao.value = false;
  logKey.value = "demoLogConfirmado";
}
function estoqueClasse(item: Etiqueta): string {
  return item.stock <= 0 ? "erro" : item.stock <= 3 ? "aviso" : "ok";
}
function estoqueTexto(item: Etiqueta): string {
  return item.stock <= 0 ? props.t.outStock : `${item.stock} ${props.t.inStock}`;
}
</script>

<template>
  <div class="landing">
    <header class="landing-top">
      <div class="logo"><span class="logo-mark">S</span> Selpa <small>{{ t.tagline }}</small></div>
      <div class="spacer" />
      <LangSwitch :locale="locale" @change="emit('setLocale', $event)" />
      <button class="btn btn-vazado" @click="emit('abrir', 'login')">{{ t.heroEnter }}</button>
    </header>

    <section class="hero">
      <h1>{{ t.heroTitle }}</h1>
      <p>{{ t.heroBody }}</p>
      <div class="hero-acoes">
        <button class="btn btn-claro" @click="emit('abrir', 'register')">{{ t.heroCta }}</button>
      </div>
    </section>

    <section class="prateleira-wrap">
      <div class="prateleira-rotulo">
        {{ t.shelfLabel }} <span class="demo-chip">{{ t.demoTag }}</span>
      </div>
      <div class="prateleira">
        <article
          v-for="(item, i) in demoShelf"
          :key="`${item.sku}-${epoca}`"
          class="etiqueta-produto"
          :class="{ acesa: acesa === item.sku, desliza: deslizando.includes(item.sku) }"
          :style="{ '--atraso': `${i * 90}ms` }"
        >
          <img :src="demoPhoto(item.name)" :alt="item.name" />
          <h3>{{ item.name }}</h3>
          <span class="estoque" :class="estoqueClasse(item)">{{ estoqueTexto(item) }}</span>
          <div class="etiqueta-preco">
            <span class="sku">{{ item.sku }}</span>
            <strong class="preco num">{{ money(item.cents, "BRL", localeTag[locale]) }}</strong>
          </div>
        </article>
      </div>
    </section>

    <section class="trilho-demo">
      <div class="trilho-intro">
        <h2>{{ t.railTitle }}</h2>
        <p>{{ t.railBody }}</p>
        <div class="trilho-tags" role="group" :aria-label="t.railTitle">
          <button
            v-for="tool in railTools"
            :key="tool"
            type="button"
            class="ferramenta-tag"
            @click="rodar(tool)"
          >
            {{ tool }}
          </button>
        </div>
      </div>
      <div class="demo-painel" role="region" :aria-label="t.railTitle" aria-live="polite">
        <div class="demo-cabeca">
          <span class="demo-chip">{{ t.demoTag }}</span>
          <span class="demo-log">{{ log }}</span>
        </div>
        <div v-if="leitura" class="demo-leitura">
          <strong>{{ leitura.name }}</strong>
          <span class="num">{{ money(leitura.cents, "BRL", localeTag[locale]) }}</span>
        </div>
        <div v-if="pedido" class="demo-pedido">
          <div class="demo-linha"><span>{{ t.customer }}</span><strong>{{ pedido.cliente }}</strong></div>
          <ul class="demo-itens">
            <li v-for="it in pedido.itens" :key="it.sku">
              <span>{{ it.qtd }}× {{ it.nome }}</span>
              <strong class="num">{{ money(it.cents, "BRL", localeTag[locale]) }}</strong>
            </li>
          </ul>
          <div class="demo-linha demo-total"><span>{{ t.total }}</span><strong class="num">{{ money(pedido.totalCents, "BRL", localeTag[locale]) }}</strong></div>
          <code class="demo-token">{{ t.demoCodigo }}: {{ pedido.token }}</code>
          <button v-if="pedindoConfirmacao && !pedidoId" class="btn btn-claro" @click="confirmar">
            {{ t.demoConfirmarCta }}
          </button>
          <div v-if="pedidoId" class="demo-confirmado">
            <span class="selo-assentado"><span aria-hidden="true">✓</span> {{ t.statusConfirmado }}</span>
            <span class="num">{{ t.demoPedidoId }} {{ pedidoId }}</span>
          </div>
          <p v-if="idempotente" class="demo-nota">{{ t.demoLogIdem }}</p>
        </div>
      </div>
    </section>

    <section class="como">
      <h2>{{ t.howTitle }}</h2>
      <div class="como-grade">
        <div class="como-item"><span class="passo">1</span><h3>{{ t.how1t }}</h3><p>{{ t.how1 }}</p></div>
        <div class="como-item"><span class="passo">2</span><h3>{{ t.how2t }}</h3><p>{{ t.how2 }}</p></div>
        <div class="como-item"><span class="passo">3</span><h3>{{ t.how3t }}</h3><p>{{ t.how3 }}</p></div>
      </div>
    </section>

    <section class="preco-faixa">
      <div class="preco-faixa-dentro">
        <h2>{{ t.pricingTitle }}</h2>
        <p>{{ t.pricingBody }}</p>
        <button class="btn btn-vazado" @click="emit('abrir', 'register')">{{ t.heroCta }}</button>
      </div>
    </section>
  </div>
</template>
