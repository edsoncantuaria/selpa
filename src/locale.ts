// Mensagens do servidor nos três idiomas da interface. O português é a chave;
// quem não manda o cabeçalho (clientes MCP, webhooks) continua recebendo português.
export type UiLocale = "pt" | "en" | "es";

export const requestLocale = (value: string | undefined): UiLocale =>
  value === "en" || value === "es" ? value : "pt";

const MESSAGES: Record<string, [en: string, es: string]> = {
  "Dados inválidos.": ["Invalid data.", "Datos no válidos."],
  "A operação falhou no servidor. Tente novamente.": ["The server could not complete the operation. Try again.", "El servidor no pudo completar la operación. Intentar de nuevo."],
  "Entre na sua conta para continuar.": ["Sign in to continue.", "Entrar en la cuenta para continuar."],
  "Sua sessão expirou. Entre de novo.": ["The session expired. Sign in again.", "La sesión expiró. Entrar de nuevo."],
  "Muitas tentativas. Espere alguns minutos e tente de novo.": ["Too many attempts. Wait a few minutes and try again.", "Demasiados intentos. Esperar unos minutos e intentar de nuevo."],
  "Informe o nome.": ["Enter the name.", "Indicar el nombre."],
  "E-mail inválido.": ["Invalid e-mail.", "Correo no válido."],
  "Informe a senha.": ["Enter the password.", "Indicar la contraseña."],
  "Sua senha precisa de pelo menos 8 caracteres.": ["The password needs at least 8 characters.", "La contraseña necesita al menos 8 caracteres."],
  "Informe o nome da loja.": ["Enter the store name.", "Indicar el nombre de la tienda."],
  "Descrição longa demais.": ["The description is too long.", "La descripción es demasiado larga."],
  "Já existe uma conta com este e-mail. Entre nela.": ["An account with this e-mail already exists. Sign in.", "Ya existe una cuenta con este correo. Iniciar sesión."],
  "E-mail ou senha não conferem.": ["E-mail or password does not match.", "El correo o la contraseña no coinciden."],
  "Se este e-mail tiver conta, o link de recuperação será enviado.": ["If this e-mail has an account, the recovery link will be sent.", "Si este correo tiene cuenta, se enviará el enlace de recuperación."],
  "Este link de recuperação não vale mais. Solicite outro.": ["This recovery link is no longer valid. Request a new one.", "Este enlace de recuperación ya no es válido. Solicitar otro."],
  "Envio de e-mail indisponível: configure SMTP_HOST no servidor.": ["E-mail delivery unavailable: set SMTP_HOST on the server.", "Envío de correo no disponible: configurar SMTP_HOST en el servidor."],
  "Foto inválida.": ["Invalid photo.", "Foto no válida."],
  "Informe o nome da categoria.": ["Enter the category name.", "Indicar el nombre de la categoría."],
  "Categoria não encontrada.": ["Category not found.", "Categoría no encontrada."],
  "Informe o SKU.": ["Enter the SKU.", "Indicar el SKU."],
  "SKU longo demais.": ["The SKU is too long.", "El SKU es demasiado largo."],
  "Informe o nome do produto.": ["Enter the product name.", "Indicar el nombre del producto."],
  "Já existe produto com este SKU no catálogo.": ["A product with this SKU already exists in the catalog.", "Ya existe un producto con este SKU en el catálogo."],
  "Produto não encontrado.": ["Product not found.", "Producto no encontrado."],
  "Informe o nome de quem vai receber o pedido.": ["Enter the customer name.", "Indicar el nombre del cliente."],
  "O pedido precisa de pelo menos um item.": ["The order needs at least one item.", "El pedido necesita al menos un ítem."],
  "Quantidade inválida em um item do pedido.": ["Invalid quantity in one of the items.", "Cantidad no válida en uno de los ítems."],
  "Estado de pedido inválido.": ["Invalid order status.", "Estado de pedido no válido."],
  "Pedido não encontrado.": ["Order not found.", "Pedido no encontrado."],
  "Pedido cancelado não aceita nova cobrança.": ["A cancelled order does not accept new charges.", "Un pedido cancelado no admite nuevos cobros."],
  "Parcelamento de 1 a 12 vezes.": ["Installments go from 1 to 12.", "Las cuotas van de 1 a 12."],
  "Este pedido já está quitado.": ["This order is already fully paid.", "Este pedido ya está pagado."],
  "O valor precisa ser de pelo menos 1,00 na moeda da loja e no máximo o saldo do pedido. Cobrança parcial permitida.": ["The amount must be at least 1.00 in the store currency and at most the order balance. Partial charges are allowed.", "El importe debe ser de al menos 1,00 en la moneda de la tienda y como máximo el saldo del pedido. Se permite el cobro parcial."],
  "Pix cobra apenas em BRL. Escolha outra forma de cobrança.": ["Pix charges only in BRL. Choose another method.", "Pix cobra solo en BRL. Elegir otra forma de cobro."],
  "Pix ainda não configurado: defina PIX_KEY no servidor.": ["Pix is not configured: set PIX_KEY on the server.", "Pix sin configurar: definir PIX_KEY en el servidor."],
  "Stripe ainda não configurado: defina STRIPE_SECRET_KEY no servidor.": ["Stripe is not configured: set STRIPE_SECRET_KEY on the server.", "Stripe sin configurar: definir STRIPE_SECRET_KEY en el servidor."],
  "Mercado Pago ainda não configurado: defina MERCADOPAGO_ACCESS_TOKEN no servidor.": ["Mercado Pago is not configured: set MERCADOPAGO_ACCESS_TOKEN on the server.", "Mercado Pago sin configurar: definir MERCADOPAGO_ACCESS_TOKEN en el servidor."],
  "A Stripe recusou a criação da cobrança. Confira a chave configurada.": ["Stripe refused the charge. Check the configured key.", "Stripe rechazó el cobro. Revisar la clave configurada."],
  "O Mercado Pago recusou a criação da cobrança. Confira o token configurado.": ["Mercado Pago refused the charge. Check the configured token.", "Mercado Pago rechazó el cobro. Revisar el token configurado."],
  "Forma de cobrança desconhecida.": ["Unknown payment method.", "Forma de cobro desconocida."],
  "Cobrança não encontrada.": ["Charge not found.", "Cobro no encontrado."],
  "Esta cobrança não está mais pendente.": ["This charge is no longer pending.", "Este cobro ya no está pendiente."],
  "Só cobranças Pix são confirmadas manualmente.": ["Only Pix charges are confirmed manually.", "Solo los cobros Pix se confirman a mano."],
  "O valor passa do saldo do pedido. Cancele esta cobrança.": ["The amount exceeds the order balance. Cancel this charge.", "El importe supera el saldo del pedido. Cancelar este cobro."],
  "Nenhum destinatário disponível para o recibo.": ["No recipient available for the receipt.", "No hay destinatario para el recibo."],
  "Não foi possível enviar o recibo.": ["The receipt could not be sent.", "No se pudo enviar el recibo."],
  "Falha no envio do e-mail.": ["E-mail delivery failed.", "Falló el envío del correo."],
  "E-mail de destino inválido.": ["Invalid recipient e-mail.", "Correo de destino no válido."],
  "Informe um nome para a chave.": ["Enter a name for the key.", "Indicar un nombre para la clave."],
  "Escolha pelo menos um escopo.": ["Choose at least one scope.", "Elegir al menos un alcance."],
};

const PATTERNS: [RegExp, en: string, es: string][] = [
  [/^Estoque insuficiente de (.+): restam (\d+)\.$/, "Not enough stock of $1: $2 left.", "Stock insuficiente de $1: quedan $2."],
  [/^Estoque insuficiente de (.+)\.$/, "Not enough stock of $1.", "Stock insuficiente de $1."],
  [/^Produto (.+) não encontrado no catálogo\.$/, "Product $1 not found in the catalog.", "Producto $1 no encontrado en el catálogo."],
];

export function translate(locale: UiLocale, message: string): string {
  if (locale === "pt") return message;
  const column = locale === "en" ? 0 : 1;
  const exact = MESSAGES[message];
  if (exact) return exact[column];
  for (const [pattern, en, es] of PATTERNS) {
    if (pattern.test(message)) return message.replace(pattern, locale === "en" ? en : es);
  }
  return message;
}

export function resetMail(locale: UiLocale, name: string, link: string): { subject: string; text: string } {
  const mails: Record<UiLocale, { subject: string; text: string }> = {
    pt: { subject: "Recuperar senha na Selpa", text: `Olá, ${name}. Para trocar a senha, abra ${link} em até 1 hora. Se a troca não foi solicitada, ignore este e-mail.` },
    en: { subject: "Selpa password recovery", text: `Hello, ${name}. To change the password, open ${link} within 1 hour. If the change was not requested, ignore this e-mail.` },
    es: { subject: "Recuperar contraseña de Selpa", text: `Hola, ${name}. Para cambiar la contraseña, abrir ${link} antes de 1 hora. Si el cambio no fue solicitado, ignorar este correo.` },
  };
  return mails[locale];
}
