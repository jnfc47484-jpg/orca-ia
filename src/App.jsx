import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { supabase, supabaseConfigured } from "./lib/supabase.js";
import { AccountWorkspace, AuthScreen } from "./Account.jsx";

const professions = ["Eletricista", "Encanador", "Pintor", "Instalador", "Técnico de ar-condicionado", "Outro"];
const knownServices = [
  { pattern: /tomada/i, label: "Instalação de tomada", unit: "un." },
  { pattern: /disjuntor/i, label: "Troca de disjuntor", unit: "un." },
  { pattern: /lumin[aá]ria|l[uú]mpada/i, label: "Instalação de luminária", unit: "un." },
  { pattern: /torneira/i, label: "Instalação ou troca de torneira", unit: "un." },
  { pattern: /chuveiro/i, label: "Instalação ou troca de chuveiro", unit: "un." },
  { pattern: /vazamento/i, label: "Reparo de vazamento", unit: "serviço" },
  { pattern: /pintura|pintar/i, label: "Serviço de pintura", unit: "serviço" },
  { pattern: /ar-condicionado|ar condicionado/i, label: "Serviço de ar-condicionado", unit: "serviço" },
  { pattern: /instala[cç][aã]o de ventilador|ventilador/i, label: "Instalação de ventilador", unit: "un." },
  { pattern: /quadro el[eé]trico/i, label: "Serviço em quadro elétrico", unit: "serviço" },
];

const navItems = [
  ["overview", "Visão geral", "◫"],
  ["newQuote", "Criar orçamento", "＋"],
  ["quotes", "Meus orçamentos", "▤"],
  ["clients", "Meus clientes", "♙"],
  ["catalog", "Catálogo de serviços", "▦"],
  ["settings", "Configurações", "⚙"],
];

const seedQuotes = [
  { id: "OR-024", client: "Mariana Costa", status: "Aguardando resposta", total: 680, date: "Hoje" },
  { id: "OR-023", client: "Rafael Martins", status: "Aprovado", total: 1250, date: "Ontem" },
  { id: "OR-022", client: "Ana Beatriz Lima", status: "Enviado", total: 420, date: "12 jun" },
];

function Icon({ name, size = 20, className = "" }) {
  const paths = {
    sparkle: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
  };
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function money(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
}

function quantityFromText(text, service) {
  const serviceMatch = service.pattern.exec(text);
  if (!serviceMatch) return "";
  const before = text.slice(Math.max(0, serviceMatch.index - 35), serviceMatch.index);
  const match = before.match(/(\d+|uma|um|duas|dois|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:\w+\s+){0,2}$/i);
  if (!match) return "";
  const words = { uma: 1, um: 1, duas: 2, dois: 2, três: 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
  return Number(match[1]) || words[match[1].toLowerCase()] || "";
}

function identifyServices(text) {
  return knownServices
    .filter((service) => service.pattern.test(text))
    .map((service) => ({
      id: `${Date.now()}-${service.label}`,
      description: service.label,
      unit: service.unit,
      quantity: quantityFromText(text, service),
      unitPrice: "",
    }));
}

function Brand({ inverse = false }) {
  return <a className={`brand ${inverse ? "brand-inverse" : ""}`} href="#inicio" aria-label="Orça IA — início"><span className="brand-mark"><Icon name="sparkle" size={21} /></span><span>orça<span className="brand-light">.ia</span></span></a>;
}

function Header({ onOpenAuth, user }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Brand />
        <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}><Icon name={menuOpen ? "close" : "menu"} /></button>
        <nav className={`main-nav ${menuOpen ? "nav-open" : ""}`} aria-label="Navegação principal">
          <a onClick={() => setMenuOpen(false)} href="#como-funciona">Como funciona</a>
          <a onClick={() => setMenuOpen(false)} href="#recursos">Recursos</a>
          <a onClick={() => setMenuOpen(false)} href="#preco">Preço</a>
          <button className="button button-quiet header-login" onClick={() => { setMenuOpen(false); onOpenAuth(); }}>{user ? "Abrir painel" : "Entrar / criar conta"}</button>
          <a className="button button-primary header-cta" onClick={() => setMenuOpen(false)} href="#demonstracao">Experimentar grátis <Icon name="arrow" size={16} /></a>
        </nav>
      </div>
    </header>
  );
}

function HeroPreview() {
  return (
    <div className="hero-visual" aria-label="Ilustração de uma proposta no Orça IA">
      <div className="visual-glow" />
      <div className="floating-chip chip-one"><span className="chip-check"><Icon name="check" size={13} /></span> Proposta organizada</div>
      <div className="floating-chip chip-two"><span className="chip-dot" /> Pronta para revisar</div>
      <div className="preview-window">
        <div className="preview-topbar"><div className="window-dots"><i /><i /><i /></div><span>orça.ia / novo orçamento</span><span className="preview-top-icon">•••</span></div>
        <div className="preview-content">
          <div className="preview-greeting"><div><span className="eyebrow">PRÉVIA ILUSTRATIVA</span><h3>Bom dia, Alex 👋</h3></div><div className="avatar">A</div></div>
          <div className="preview-message"><div className="message-avatar">MC</div><div><span className="muted small">Mensagem do cliente</span><p>“Preciso instalar três tomadas e trocar um disjuntor.”</p></div></div>
          <div className="preview-processing"><span className="processing-orbit"><Icon name="sparkle" size={15} /></span><div><strong>Solicitação organizada</strong><span>Confira os itens e preencha os valores</span></div><Icon name="check" size={16} className="green-icon" /></div>
          <div className="preview-items">
            <div className="preview-item"><span className="item-mini-icon">01</span><span>Instalação de tomadas <small>3 unidades mencionadas</small></span><b>Confirmar</b></div>
            <div className="preview-item"><span className="item-mini-icon">02</span><span>Troca de disjuntor <small>Quantidade a confirmar</small></span><b>Confirmar</b></div>
          </div>
          <div className="preview-total"><span>Total da proposta</span><span className="total-pending">A definir por você</span></div>
          <div className="preview-footer"><span><Icon name="shield" size={13} /> Você confirma cada item e valor</span><span className="mini-arrow"><Icon name="arrow" size={15} /></span></div>
        </div>
      </div>
      <div className="visual-spark spark-a">✳</div><div className="visual-spark spark-b">✳</div>
    </div>
  );
}

function LandingPage({ onOpenAuth, user, onCheckout, checkoutBusy, checkoutNotice }) {
  const [openFaq, setOpenFaq] = useState(0);
  const faqs = [
    ["O Orça IA define os preços automaticamente?", "Não. A ferramenta não inventa preços. Você informa e confirma cada valor antes de compartilhar uma proposta."],
    ["Preciso criar uma conta para testar?", "Não. A demonstração funciona no seu navegador, sem cadastro, cobrança ou acesso a dados de outras pessoas."],
    ["O que acontece depois da compra?", "O acesso Pro só é habilitado após a confirmação segura do pagamento pelo provedor de checkout. A integração ainda depende das credenciais e do webhook do provedor."],
    ["Posso baixar a proposta em PDF?", "Sim. Use “Imprimir / salvar PDF” na demonstração e selecione “Salvar como PDF” na janela de impressão do navegador."],
  ];
  return <>
    <Header onOpenAuth={onOpenAuth} user={user} />
    <main>
      {checkoutNotice && <div className="checkout-notice" role="status">{checkoutNotice}</div>}
      <section id="inicio" className="hero-section">
        <div className="hero-grid-pattern" />
        <div className="container hero-layout">
          <div className="hero-copy">
            <div className="hero-pill"><span className="pill-spark"><Icon name="sparkle" size={14} /></span> MENOS TEMPO NO PAPEL, MAIS TEMPO NO SERVIÇO</div>
            <h1>Seus orçamentos profissionais, <span>sem perder horas</span> trabalhando neles.</h1>
            <p className="hero-description">Transforme pedidos de clientes em orçamentos organizados e profissionais com a ajuda da inteligência artificial.</p>
            <div className="hero-actions"><a className="button button-primary button-large" href="#demonstracao">Experimentar gratuitamente <Icon name="arrow" size={18} /></a><a className="button button-outline button-large" href="#como-funciona">Conhecer o Orça IA</a></div>
            <div className="hero-note"><span><Icon name="check" size={14} /></span> Gratuito para experimentar <i /> Sem cartão de crédito <i /> Seus valores, suas regras</div>
          </div>
          <HeroPreview />
        </div>
        <div className="container trust-strip"><span>FEITO PARA QUEM FAZ ACONTECER</span><div className="trade-list"><span>⚡ Eletricistas</span><span>⌁ Encanadores</span><span>◉ Pintores</span><span>⌂ Instaladores</span><span>❄ Técnicos</span></div></div>
      </section>

      <section id="como-funciona" className="section how-section">
        <div className="container">
          <div className="section-heading centered"><span className="eyebrow">SIMPLES COMO DEVERIA SER</span><h2>Do pedido à proposta.<br /><span>Sem complicar.</span></h2><p>Uma rotina mais organizada, do primeiro contato até o acompanhamento do orçamento.</p></div>
          <div className="steps-grid">
            {[["01", "Cole a mensagem", "Comece com o pedido que chegou pelo WhatsApp ou conte o serviço com suas palavras.", "message"], ["02", "Revise os serviços", "Confira o que foi identificado, complete quantidades e esclareça o que ainda falta.", "sparkle"], ["03", "Confirme seus valores", "Preencha os preços que você definiu. O Orça IA não inventa valores nem materiais.", "check"]].map(([number, title, copy, icon]) => <article className="step-card" key={number}><span className="step-number">{number}</span><div className="step-icon"><Icon name={icon === "message" ? "file" : icon} /></div><h3>{title}</h3><p>{copy}</p><span className="step-line" /></article>)}
          </div>
          <div className="flow-note"><Icon name="shield" size={18} /><span><b>Você no controle:</b> revise o escopo, confirme quantidades e defina cada preço antes de enviar.</span></div>
        </div>
      </section>

      <section id="demonstracao" className="section demo-section">
        <div className="container">
          <div className="demo-heading"><div><span className="eyebrow">EXPERIMENTE AGORA · SEM CADASTRO</span><h2>Faça um orçamento<br />de demonstração.</h2><p>Teste a identificação local de serviços no navegador. Nenhuma mensagem sai deste dispositivo.</p></div><div className="demo-badge"><span /> DADOS FICTÍCIOS · NÃO SALVOS</div></div>
          <QuoteBuilder standalone />
        </div>
      </section>

      <section id="recursos" className="section features-section">
        <div className="container features-layout">
          <div className="features-intro"><span className="eyebrow">FEITO PARA A VIDA REAL</span><h2>Seu trabalho é técnico.<br /><span>Seu orçamento também.</span></h2><p>Apresente o que você faz com clareza, organize o retorno dos clientes e leve menos trabalho para casa.</p><a className="text-link" href="#demonstracao">Testar demonstração <Icon name="arrow" size={16} /></a></div>
          <div className="features-grid">
            <Feature icon="file" title="Propostas profissionais" text="Escopo, valores, condições e validade em um documento que representa seu trabalho." />
            <Feature icon="clock" title="Acompanhamento simples" text="Organize propostas por status e lembre de retomar o contato na hora certa." />
            <Feature icon="sparkle" title="Revisão assistida" text="Organize pedidos escritos e identifique informações que ainda precisam ser confirmadas." />
            <Feature icon="shield" title="Privacidade em primeiro lugar" text="Sua demonstração não envia dados. Na conta, políticas RLS isolam os registros por profissional." />
          </div>
        </div>
      </section>

      <section className="section testimonial-section"><div className="container"><div className="testimonial-card"><div className="testimonial-mark"><Icon name="sparkle" size={24} /></div><div><span className="eyebrow">O JEITO ORÇA IA DE TRABALHAR</span><h2>Você entende do serviço.<br />A proposta só precisa acompanhar.</h2><p>Organização profissional para quem faz o trabalho acontecer — sem tirar de você a decisão sobre o que será feito e quanto custa.</p></div><a className="button button-light" href="#demonstracao">Conhecer na prática <Icon name="arrow" size={17} /></a></div></div></section>

      <section id="preco" className="section price-section">            <div className="container price-layout"><div className="price-copy"><span className="eyebrow">UM PLANO. SEM SURPRESAS.</span><h2>Seu negócio merece<br />uma ferramenta à altura.</h2><p>Um pagamento único para acesso vitalício ao Orça IA Pro, conforme os termos de uso.</p><div className="price-proof"><span><Icon name="check" size={15} /> Sem mensalidade</span><span><Icon name="check" size={15} /> Sem cobrança recorrente</span><span><Icon name="check" size={15} /> Pagamento confirmado com segurança</span></div></div><div className="price-card"><div className="price-card-top"><span className="plan-tag">ORÇA IA PRO</span><span className="payment-tag">PAGAMENTO ÚNICO</span></div><div className="price-value"><span>R$</span>97<span className="price-cents">,00</span></div><p>Para trabalhar com mais organização, do seu jeito.</p><ul>{["Orçamentos profissionais", "Gestão de clientes e serviços", "Acompanhamento de propostas", "Acesso vitalício conforme os termos"].map((item) => <li key={item}><Icon name="check" size={16} />{item}</li>)}</ul><CheckoutButton onCheckout={onCheckout} user={user} busy={checkoutBusy} /><small>Pagamento seguro de R$ 97,00 por checkout Stripe. O acesso só é liberado após confirmação do pagamento pelo webhook assinado.</small></div></div></section>

      <section className="section faq-section"><div className="container faq-layout"><div><span className="eyebrow">AINDA TEM DÚVIDAS?</span><h2>Perguntas frequentes</h2><p>Sem letras miúdas. Se algo não estiver claro, é importante perguntar.</p></div><div className="faq-list">{faqs.map(([question, answer], i) => <div className={`faq-item ${openFaq === i ? "faq-open" : ""}`} key={question}><button onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}>{question}<span>{openFaq === i ? "−" : "+"}</span></button><div className="faq-answer"><p>{answer}</p></div></div>)}</div></div></section>
    </main>
    <footer className="site-footer"><div className="container footer-inner"><Brand inverse /><span>Propostas mais claras. Rotinas mais leves.</span><span>© {new Date().getFullYear()} Orça IA</span></div><div className="container footer-disclaimer">Produto em preparação. Autenticação, persistência de dados e checkout requerem credenciais e configuração do projeto Supabase e do provedor de pagamento.</div></footer>
  </>;
}

function Feature({ icon, title, text }) {
  return <article className="feature-card"><div className="feature-icon"><Icon name={icon} /></div><h3>{title}</h3><p>{text}</p></article>;
}

function CheckoutButton({ onCheckout, user, busy }) {
  return <button className="button button-primary checkout-button" onClick={onCheckout} disabled={busy}>{busy ? "Abrindo checkout seguro…" : user ? "Comprar Orça IA Pro" : "Entrar para continuar à compra"} <Icon name="arrow" size={17} /></button>;
}

export function QuoteBuilder({ standalone = false, onSave, clients = [], catalog = [], saving = false, saveMessage = "", professionalNameDefault = "" }) {
  const [profession, setProfession] = useState(professions[0]);
  const [request, setRequest] = useState("");
  const [items, setItems] = useState([]);
  const [professionalName, setProfessionalName] = useState(professionalNameDefault);
  const [clientName, setClientName] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [logoPreview, setLogoPreview] = useState("");
  const [deadline, setDeadline] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [validityDays, setValidityDays] = useState("15");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [processing, setProcessing] = useState(false);
  const total = useMemo(() => items.reduce((sum, item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    if (item.quantity === "" || item.unitPrice === "" || !Number.isFinite(quantity) || !Number.isFinite(unitPrice) || quantity < 0 || unitPrice < 0) return sum;
    return sum + quantity * unitPrice;
  }, 0), [items]);
  const missing = useMemo(() => {
    const needs = [];
    if (!professionalName.trim()) needs.push("nome profissional");
    if (!clientName.trim()) needs.push("nome do cliente");
    if (items.some((item) => !item.description.trim())) needs.push("descrições dos serviços");
    if (items.some((item) => item.quantity === "" || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) < 0)) needs.push("quantidades válidas");
    if (items.some((item) => item.unitPrice === "" || !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0)) needs.push("preços unitários definidos por você");
    if (!Number.isFinite(Number(validityDays)) || Number(validityDays) < 1) needs.push("validade da proposta");
    return needs;
  }, [clientName, items, professionalName, validityDays]);

  function analyzeRequest() {
    if (!request.trim()) {
      setMessageType("info");
      setMessage("Escreva ou cole a descrição do serviço para começar.");
      return;
    }
    setProcessing(true);
    setMessage("");
    const result = identifyServices(request);
    setItems(result);
    setProcessing(false);
    setMessageType(result.length ? "success" : "info");
    setMessage(result.length ? `${result.length} serviço(s) identificado(s) por palavras-chave. Revise e complete os campos.` : "Nenhum serviço conhecido foi identificado. Tente descrever itens como tomadas, torneiras, pintura ou luminárias.");
  }

  function updateItem(id, field, value) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
  }

  function addBlankItem() {
    setItems((current) => [...current, { id: `${Date.now()}-manual`, description: "", unit: "serviço", quantity: "", unitPrice: "" }]);
  }

  function addCatalogItem() {
    const service = catalog.find((entry) => entry.id === selectedCatalogId);
    if (!service) return;
    setItems((current) => [...current, {
      id: `${Date.now()}-${service.id}`,
      description: service.name,
      unit: service.unit,
      quantity: "",
      unitPrice: service.price == null ? "" : String(service.price),
    }]);
  }

  function readLogo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setMessageType("error");
      setMessage("Escolha um logotipo PNG, JPEG ou WebP de até 2 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(String(reader.result));
    reader.onerror = () => {
      setMessageType("error");
      setMessage("Não foi possível ler o logotipo selecionado.");
    };
    reader.readAsDataURL(file);
  }

  function printQuote() {
    if (!items.length) {
      setMessage("Identifique ou adicione pelo menos um serviço antes de imprimir.");
      return;
    }
    window.print();
  }

  function saveBudget() {
    if (!onSave || missing.length || !items.length) return;
    const validity = new Date();
    validity.setDate(validity.getDate() + (Number(validityDays) || 15));
    onSave({
      clientId: selectedClientId || null,
      clientName: clients.find((client) => client.id === selectedClientId)?.name || clientName.trim(),
      description: request.trim(),
      services: items.map((item) => ({
        name: item.description.trim(),
        quantity: Number(item.quantity),
        unit: item.unit,
        unit_price: Number(item.unitPrice),
      })),
      total,
      deadline,
      paymentTerms,
      notes,
      validUntil: validity.toISOString().slice(0, 10),
    });
  }

  return <>
  <div className={`builder-card ${standalone ? "builder-standalone" : ""}`}>
    <div className="builder-header"><div className="builder-title"><span className="builder-spark"><Icon name="sparkle" size={18} /></span><div><h3>Gerador Inteligente de Orçamentos</h3><p>Organize o pedido e revise cada detalhe</p></div></div><span className="local-label"><span /> PROCESSAMENTO LOCAL</span></div>
    <div className="builder-grid">
      <div className="builder-inputs">
        <label className="field-label" htmlFor={standalone ? "demo-profession" : "app-profession"}>Sua profissão</label>
        <select id={standalone ? "demo-profession" : "app-profession"} value={profession} onChange={(e) => setProfession(e.target.value)}>{professions.map((p) => <option key={p}>{p}</option>)}</select>
        <label className="field-label request-label" htmlFor={standalone ? "demo-request" : "app-request"}>O que o cliente precisa?</label>
        <textarea id={standalone ? "demo-request" : "app-request"} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="Cole a mensagem do cliente ou descreva o serviço. Ex.: instalar três tomadas e trocar um disjuntor." rows="5" />
        <div className="privacy-caption"><Icon name="shield" size={15} /> Esta demonstração identifica palavras-chave no navegador. Não usa IA externa nem envia ou salva sua mensagem.</div>
        <button className="button button-primary analyze-button" onClick={analyzeRequest} disabled={processing}><Icon name="sparkle" size={17} />{processing ? "Organizando pedido…" : "Identificar serviços"}</button>
        {message && <div className={`form-message message-${messageType}`} role="status">{message}</div>}
      </div>
      <div className="builder-output">
        <div className="output-title"><div><h4>Itens do orçamento</h4><p>Revise e complete os campos</p></div><div className="output-controls">{onSave && catalog.length > 0 && <><select aria-label="Serviço do catálogo" value={selectedCatalogId} onChange={(event) => setSelectedCatalogId(event.target.value)}><option value="">Do meu catálogo</option>{catalog.map((service) => <option value={service.id} key={service.id}>{service.name}{service.price == null ? "" : ` · ${money(service.price)}`}</option>)}</select><button className="button button-add" onClick={addCatalogItem} disabled={!selectedCatalogId}><Icon name="plus" size={16} /> Do catálogo</button></>}<button className="button button-add" onClick={addBlankItem}><Icon name="plus" size={16} /> Adicionar item</button></div></div>
        {items.length ? <div className="editable-items">
          <div className="item-column-head"><span>DESCRIÇÃO</span><span>QTD.</span><span>VALOR UNIT.</span></div>
          {items.map((item) => <div className="editable-item" key={item.id}>
            <input aria-label="Descrição do serviço" value={item.description} onChange={(e) => updateItem(item.id, "description", e.target.value)} placeholder="Descrição do serviço" />
            <input aria-label="Quantidade" type="number" min="0" step="1" value={item.quantity} onChange={(e) => updateItem(item.id, "quantity", e.target.value)} placeholder="—" />
            <div className="price-input-wrap"><span>R$</span><input aria-label="Preço unitário definido pelo profissional" type="number" min="0" step="0.01" value={item.unitPrice} onChange={(e) => updateItem(item.id, "unitPrice", e.target.value)} placeholder="0,00" /></div>
            <button className="remove-item" aria-label={`Remover ${item.description || "item"}`} onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}>×</button>
          </div>)}
        </div> : <div className="empty-items"><div className="empty-icon"><Icon name="file" size={23} /></div><strong>Seus serviços aparecerão aqui</strong><span>Escreva o pedido e selecione “Identificar serviços”.</span></div>}
        <div className="quote-total"><span>Total da proposta <small>Calculado com os valores que você informar</small></span><strong>{money(total)}</strong></div>
        {items.length > 0 && <div className={`missing-info ${missing.length ? "" : "all-confirmed"}`}><Icon name={missing.length ? "clock" : "check"} size={16} /><span>{missing.length ? `Ainda falta confirmar: ${missing.join(", ")}.` : "Campos preenchidos. Revise os detalhes antes de compartilhar."}</span></div>}
        <div className="quote-meta-fields">
          <label><span>Nome do profissional / empresa</span><input value={professionalName} onChange={(e) => setProfessionalName(e.target.value)} placeholder="Seu nome ou empresa" /></label>
          <label><span>Cliente</span>{onSave && clients.length > 0
            ? <select value={selectedClientId} onChange={(e) => { setSelectedClientId(e.target.value); setClientName(clients.find((client) => client.id === e.target.value)?.name || ""); }}><option value="">Selecione ou informe abaixo</option>{clients.map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}</select>
            : null}<input value={clientName} onChange={(e) => { setClientName(e.target.value); setSelectedClientId(""); }} placeholder="Nome do cliente" /></label>
          <label><span>Prazo estimado</span><input value={deadline} onChange={(e) => setDeadline(e.target.value)} placeholder="A combinar" /></label>
          <label><span>Condições de pagamento</span><input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="Defina as condições" /></label>
          <label><span>Validade (dias)</span><input type="number" min="1" value={validityDays} onChange={(e) => setValidityDays(e.target.value)} placeholder="15" /></label>
          <label className="full-width"><span>Observações</span><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações da proposta (opcional)" /></label>
          <label className="full-width"><span>Logotipo (opcional, até 2 MB)</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={readLogo} /></label>
        </div>
        <div className="builder-actions">{onSave && <button className="button button-primary save-budget-button" onClick={saveBudget} disabled={saving || missing.length > 0 || !items.length}><Icon name="check" size={15} />{saving ? "Salvando…" : "Salvar orçamento"}</button>}<button className="button button-dark" onClick={printQuote}><Icon name="download" size={16} /> Imprimir / salvar PDF</button><span>{onSave ? "Dados salvos na sua conta Supabase" : "Demonstração · não armazenada"}</span></div>
        {saveMessage && <div className="form-message message-success" role="status">{saveMessage}</div>}
      </div>
    </div>
    <div className="builder-disclaimer">Valores fictícios não são adicionados automaticamente. Confirme escopo, quantidades e preços antes de apresentar qualquer proposta.</div>
    {createPortal(<div className="print-only print-quote">
      <div className="print-brand"><span className="print-company">{logoPreview && <img src={logoPreview} alt="" />}{professionalName || "Profissional"}</span><span>PROPOSTA COMERCIAL</span></div>
      <p className="print-date">Emitida em {new Date().toLocaleDateString("pt-BR")} · Válida por {validityDays || "a definir"} dias</p>
      <h1>Proposta de serviços</h1><p>Profissional: {professionalName || "A confirmar"} · {profession}</p><p>Cliente: {clientName || "A confirmar"}</p>
      <table><thead><tr><th>Serviço</th><th>Qtd.</th><th>Valor unitário</th><th>Total</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.description || "Serviço a especificar"}</td><td>{item.quantity || "A confirmar"}</td><td>{item.unitPrice === "" ? "A confirmar" : money(Number(item.unitPrice))}</td><td>{item.quantity && item.unitPrice !== "" ? money(Number(item.quantity) * Number(item.unitPrice)) : "A confirmar"}</td></tr>)}</tbody></table>
      <div className="print-total"><span>Valor total</span><strong>{missing.length ? "A confirmar" : money(total)}</strong></div>
      <div className="print-terms"><h3>Prazo e condições</h3><p><b>Prazo estimado:</b> {deadline || "A combinar"}</p><p><b>Pagamento:</b> {paymentTerms || "A combinar com o profissional"}</p>{notes && <p><b>Observações:</b> {notes}</p>}<p>Esta proposta demonstrativa não é armazenada ou enviada pelo Orça IA.</p></div>
    </div>, document.body)}
  </div>
  </>;
}

function Dashboard({ onNavigate }) {
  const approved = seedQuotes.filter((quote) => quote.status === "Aprovado").length;
  return <div className="dashboard-body">
    <div className="workspace-welcome"><div><span className="eyebrow">VISÃO GERAL · AMBIENTE DEMONSTRATIVO</span><h1>Bom dia, profissional <span>👋</span></h1><p>Um resumo ilustrativo para você conhecer a organização do painel.</p></div><button className="button button-primary" onClick={() => onNavigate("newQuote")}><Icon name="plus" size={17} /> Novo orçamento</button></div>
    <div className="demo-warning"><Icon name="shield" size={16} /> Estes dados são fictícios e existem apenas nesta prévia; não representam uma conta conectada nem são salvos.</div>
    <div className="stat-grid">{[["Orçamentos criados", "24", "+ 4 neste mês", "file"], ["Enviados", "12", "Acompanhe as respostas", "arrow"], ["Aprovados", String(approved + 7), "7 neste mês", "check"], ["Valor em propostas", "R$ 8.420", "Dados ilustrativos", "sparkle"]].map(([title, value, caption, icon]) => <div className="stat-card" key={title}><span className="stat-icon"><Icon name={icon} size={19} /></span><span className="stat-label">{title}</span><strong>{value}</strong><small>{caption}</small></div>)}</div>
    <div className="dashboard-lower"><div className="panel recent-panel"><div className="panel-heading"><div><h3>Orçamentos recentes</h3><p>Últimas propostas demonstrativas</p></div><button className="text-link" onClick={() => onNavigate("quotes")}>Ver todos <Icon name="arrow" size={15} /></button></div><QuoteTable /></div><div className="panel overview-panel"><div className="panel-heading"><div><h3>Atividade do mês</h3><p>Exemplo visual de acompanhamento</p></div></div><div className="chart-summary"><strong>R$ 3.840</strong><span>em propostas fictícias</span></div><div className="bar-chart" aria-label="Gráfico ilustrativo de atividade">{[34, 52, 43, 69, 48, 77, 59, 88, 63, 72, 49, 92].map((height, i) => <div className="bar-column" key={i}><span style={{ height: `${height}%`, animationDelay: `${i * 45}ms` }} /></div>)}</div><div className="chart-months"><span>Jan</span><span>Fev</span><span>Mar</span><span>Abr</span><span>Mai</span><span>Jun</span></div><div className="chart-note">Gráfico de exemplo. Seus dados aparecerão após configurar sua conta.</div></div></div>
    <div className="dashboard-quick"><button onClick={() => onNavigate("newQuote")}><span className="quick-icon"><Icon name="plus" /></span><span><b>Criar um orçamento</b><small>Organize um novo pedido</small></span><Icon name="arrow" size={17} /></button><button onClick={() => onNavigate("clients")}><span className="quick-icon"><Icon name="file" /></span><span><b>Organizar clientes</b><small>Acesse a área de clientes</small></span><Icon name="arrow" size={17} /></button></div>
  </div>;
}

function QuoteTable() {
  return <div className="quote-table"><div className="table-head"><span>PROPOSTA / CLIENTE</span><span>STATUS</span><span>VALOR</span><span>DATA</span></div>{seedQuotes.map((quote) => <div className="table-row" key={quote.id}><span><b>{quote.id}</b><small>{quote.client}</small></span><span><i className={`status-dot ${quote.status.toLowerCase().replace(" ", "-")}`} />{quote.status}</span><strong>{money(quote.total)}</strong><span>{quote.date}</span></div>)}</div>;
}

function Workspace({ onExit }) {
  const [active, setActive] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [clients, setClients] = useState([]);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [appMessage, setAppMessage] = useState("");
  const [appMessageType, setAppMessageType] = useState("success");
  const [accountPanel, setAccountPanel] = useState(false);
  const title = navItems.find(([key]) => key === active)?.[1] || "Visão geral";

  function addClient(e) {
    e.preventDefault();
    if (!clientName.trim()) {
      setAppMessageType("error");
      setAppMessage("Informe o nome do cliente para adicioná-lo.");
      return;
    }
    setClients((current) => [...current, { id: Date.now(), name: clientName.trim(), phone: clientPhone.trim() }]);
    setClientName("");
    setClientPhone("");
    setAppMessageType("success");
    setAppMessage("Cliente adicionado à lista temporária desta prévia.");
  }

  function renderContent() {
    if (active === "overview") return <Dashboard onNavigate={setActive} />;
    if (active === "newQuote") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">NOVO ORÇAMENTO</span><h1>Organize o próximo serviço.</h1><p>Preencha o pedido, revise o escopo e defina seus valores.</p></div></div><QuoteBuilder /></div>;
    if (active === "quotes") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">PROPOSTAS</span><h1>Meus orçamentos</h1><p>Acompanhe o status de cada proposta demonstrativa.</p></div><button className="button button-primary" onClick={() => setActive("newQuote")}><Icon name="plus" size={16} /> Novo orçamento</button></div><div className="panel full-panel"><QuoteTable /></div></div>;
    if (active === "clients") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">RELACIONAMENTO</span><h1>Meus clientes</h1><p>Cadastre clientes localmente nesta prévia de interface.</p></div></div><div className="panel client-panel"><h3>Adicionar cliente</h3><form className="client-form" onSubmit={addClient}><label>Nome<input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Nome do cliente" /></label><label>Telefone<input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="(00) 00000-0000" /></label><button className="button button-primary">Adicionar</button></form>{appMessage && <p className={`form-message message-${appMessageType}`} role="status">{appMessage}</p>}{clients.length ? <div className="client-list">{clients.map((client) => <div className="client-row" key={client.id}><span className="avatar">{client.name.slice(0, 1).toUpperCase()}</span><span><b>{client.name}</b><small>{client.phone || "Telefone não informado"}</small></span><button aria-label={`Remover ${client.name}`} onClick={() => setClients((current) => current.filter((item) => item.id !== client.id))}>Remover</button></div>)}</div> : <div className="empty-items"><div className="empty-icon"><Icon name="file" size={22} /></div><strong>Nenhum cliente nesta sessão</strong><span>Os dados não serão mantidos após recarregar a página.</span></div>}</div></div>;
    if (active === "catalog") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">SERVIÇOS</span><h1>Catálogo de serviços</h1><p>Uma referência para preencher suas próximas propostas.</p></div></div><div className="panel catalog-panel"><div className="catalog-note"><Icon name="shield" size={18} /><span>Preços não são sugeridos nem preenchidos automaticamente. Defina valores somente após configurar sua conta profissional.</span></div>{knownServices.slice(0, 6).map((service) => <div className="catalog-row" key={service.label}><span className="quick-icon"><Icon name="file" size={17} /></span><span><b>{service.label}</b><small>Unidade: {service.unit}</small></span><span className="catalog-price">Preço a definir pelo profissional</span></div>)}</div></div>;
    return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">SUA CONTA</span><h1>Configurações</h1><p>Configure suas integrações para habilitar a experiência da conta.</p></div></div><div className="panel settings-panel"><div className="settings-notice"><span className={`settings-status ${supabaseConfigured ? "connected" : ""}`} /><div><h3>{supabaseConfigured ? "Supabase configurado" : "Conecte seu projeto Supabase"}</h3><p>{supabaseConfigured ? "As variáveis locais foram encontradas. Configure autenticação, schema e políticas RLS antes de persistir dados." : "O login e o armazenamento ainda não estão ativos. Configure as variáveis de ambiente e execute o schema SQL."}</p></div></div><ol><li>Crie um projeto Supabase e configure o provedor de autenticação.</li><li>Copie as variáveis do arquivo <code>.env.example</code> para <code>.env.local</code>.</li><li>Execute <code>supabase/schema.sql</code> no SQL Editor do seu projeto.</li><li>Configure o webhook seguro do checkout no servidor; nunca habilite o plano só pelo clique.</li></ol><div className="warning-box">Nenhuma chave secreta ou credencial de servidor deve ser adicionada ao frontend.</div></div></div>;
  }

  return <div className="workspace">
    <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}><div className="sidebar-brand"><Brand /><button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Fechar menu"><Icon name="close" size={18} /></button></div><div className="sidebar-profile"><div className="profile-avatar">P</div><div><b>Profissional</b><span>Prévia demonstrativa</span></div><span className="profile-chevron">⌄</span></div><span className="sidebar-label">MENU PRINCIPAL</span><nav className="sidebar-nav" aria-label="Menu do painel">{navItems.map(([key, label, icon]) => <button key={key} className={active === key ? "active" : ""} onClick={() => { setActive(key); setSidebarOpen(false); }}><span className="nav-icon">{icon}</span>{label}{key === "quotes" && <span className="nav-count">3</span>}</button>)}</nav><div className="sidebar-spacer" /><div className="sidebar-plan"><span className="plan-orbit"><Icon name="sparkle" size={16} /></span><b>Orça IA Pro</b><p>Explore esta prévia e conheça o fluxo de trabalho.</p><a href="#preco" onClick={onExit}>Conhecer o plano <Icon name="arrow" size={13} /></a></div><button className="sidebar-logout" onClick={onExit}>← Voltar ao site</button><div className="sidebar-footer"><span className="online-dot" /> Prévia interativa local</div></aside>
    {sidebarOpen && <button className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Fechar menu" />}
    <div className="workspace-main"><header className="workspace-header"><div className="workspace-header-left"><button className="workspace-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu"><Icon name="menu" /></button><span>Painel</span><i>/</i><b>{title}</b></div><div className="workspace-header-right"><span className="preview-mode"><span /> MODO DEMONSTRAÇÃO</span><button className="header-avatar" onClick={() => setAccountPanel(!accountPanel)} aria-label="Abrir informações de conta">P</button>{accountPanel && <div className="account-popover"><b>Prévia local</b><p>Esta sessão não está conectada a uma conta.</p><button onClick={() => { setActive("settings"); setAccountPanel(false); }}>Configurar integração</button></div>}</div></header><main className="workspace-content">{renderContent()}</main><footer className="workspace-bottom"><span>Orça IA · Ambiente demonstrativo</span><span>Dados desta prévia não são armazenados</span></footer></div>
  </div>;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [showAuth, setShowAuth] = useState(new URLSearchParams(window.location.search).get("auth") === "update-password");
  const [authMode, setAuthMode] = useState(new URLSearchParams(window.location.search).get("auth") === "update-password" ? "update-password" : "signin");
  const [authNotice, setAuthNotice] = useState("");
  const [checkoutNotice, setCheckoutNotice] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutAfterAuth, setCheckoutAfterAuth] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") {
        setAuthMode("update-password");
        setShowAuth(true);
      } else if (nextSession) {
        setShowAuth(false);
      }
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthNotice(`Não foi possível restaurar a sessão: ${error.message}`);
      setSession(data?.session || null);
      setAuthLoading(false);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    const checkoutStatus = new URLSearchParams(window.location.search).get("checkout");
    if (checkoutStatus === "success") setCheckoutNotice("Retorno do checkout recebido. Estamos aguardando a confirmação segura do pagamento; o plano só será ativado quando o webhook confirmar a transação.");
    if (checkoutStatus === "cancelled") setCheckoutNotice("Checkout cancelado. Nenhuma compra ou liberação de acesso foi registrada.");
  }, []);

  useEffect(() => {
    const handleAnchor = (event) => {
      if (event.target.closest('a[href^="#"]') && !session) setShowAuth(false);
    };
    document.addEventListener("click", handleAnchor);
    return () => document.removeEventListener("click", handleAnchor);
  }, [session]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll(".step-card, .feature-card, .testimonial-card, .price-card, .faq-item").forEach((element) => {
      element.classList.add("reveal-on-scroll");
      observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);
  async function beginCheckout() {
    if (!session) {
      setCheckoutAfterAuth(true);
      setAuthMode("signin");
      setShowAuth(true);
      return;
    }
    if (checkoutBusy) return;
    setCheckoutError("");
    setCheckoutNotice("");
    setCheckoutBusy(true);
    if (!supabase) {
      setCheckoutError("Supabase não está configurado.");
      setCheckoutBusy(false);
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout-session");
      if (error) throw new Error(error.message);
      const checkoutUrl = data?.url ? new URL(data.url) : null;
      if (!checkoutUrl || checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com") {
        throw new Error("O serviço de checkout não retornou uma URL segura.");
      }
      window.location.assign(checkoutUrl.href);
    } catch (error) {
      setCheckoutError(`Não foi possível iniciar o checkout: ${error.message}`);
      setShowAuth(false);
    } finally {
      setCheckoutBusy(false);
    }
  }

  useEffect(() => {
    if (session && checkoutAfterAuth) {
      setCheckoutAfterAuth(false);
      beginCheckout();
    }
  }, [session, checkoutAfterAuth]);

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setCheckoutError(`Não foi possível sair da conta: ${error.message}`);
    else {
      setSession(null);
      setShowAuth(false);
      setCheckoutError("");
    }
  }

  if (authLoading) return <main className="auth-loading"><span className="loading-spinner" />Restaurando sua sessão segura…</main>;
  if (session && !showAuth) {
    return <AccountWorkspace key={session.user.id} user={session.user} onSignOut={signOut} onCheckout={beginCheckout} checkoutError={checkoutError} checkoutBusy={checkoutBusy} QuoteBuilder={QuoteBuilder} />;
  }
  if (showAuth) return <AuthScreen mode={authMode} setMode={setAuthMode} onBack={() => { setShowAuth(false); setAuthNotice(""); }} notice={authNotice} onClearNotice={() => setAuthNotice("")} />;
  return <LandingPage onOpenAuth={() => {
    setCheckoutError("");
    if (!session) setShowAuth(true);
  }} user={session?.user} onCheckout={beginCheckout} checkoutBusy={checkoutBusy} checkoutNotice={checkoutNotice || checkoutError} />;
}
