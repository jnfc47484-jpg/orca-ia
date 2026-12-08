import React, { useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "./lib/supabase.js";
import {
  createClientRecord,
  createBudgetRecord,
  createServiceRecord,
  loadAccountData,
  removeBudgetRecord,
  removeClientRecord,
  removeServiceRecord,
  updateAccountProfile,
  updateBudgetStatus,
  updateClientRecord,
  updateServiceRecord,
} from "./lib/data.js";

function AccountIcon({ name }) {
  const paths = {
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    sparkle: <><path d="m12 3 2 6 6 3-6 2-2 6-2-6-6-2 6-3 2-6Z" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  };
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.file}</svg>;
}

function AuthBrand() {
  return <a className="brand" href={import.meta.env.BASE_URL} aria-label="Orça IA — início"><span className="brand-mark"><AccountIcon name="sparkle" /></span><span>orça<span className="brand-light">.ia</span></span></a>;
}

export function AuthScreen({ mode, setMode, onBack, notice, onClearNotice }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");

  async function submit(event) {
    event.preventDefault();
    if (!supabase) {
      setMessageType("error");
      setMessage("O Supabase ainda não está configurado. Copie os dados do projeto para .env.local e reinicie o servidor.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signup") {
        if (password.length < 8) throw new Error("A senha deve ter pelo menos 8 caracteres.");
        if (password !== confirmPassword) throw new Error("As senhas não coincidem.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.href).toString() },
        });
        if (error) throw error;
        if (!data.session) {
          setMessageType("success");
          setMessage("Conta criada. Confirme o endereço pelo link enviado por e-mail para entrar.");
        }
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === "recover") {
        const appBaseUrl = new URL(import.meta.env.BASE_URL, window.location.href);
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: new URL("?auth=update-password", appBaseUrl).toString() });
        if (error) throw error;
        setMessageType("success");
        setMessage("Se houver uma conta com esse e-mail, enviaremos um link para redefinir a senha.");
      } else {
        if (password.length < 8) throw new Error("A senha deve ter pelo menos 8 caracteres.");
        if (password !== confirmPassword) throw new Error("As senhas não coincidem.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessageType("success");
        setMessage("Senha atualizada.");
        setMode("signin");
      }
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Não foi possível concluir a solicitação. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  const heading = mode === "signup" ? "Crie sua conta" : mode === "recover" ? "Recuperar senha" : mode === "update-password" ? "Defina uma nova senha" : "Boas-vindas de volta";
  return <main className="auth-page">
    <div className="auth-card">
      <button className="auth-back" onClick={onBack}>← Voltar ao site</button>
      <AuthBrand />
      <span className="eyebrow auth-eyebrow">SUA CONTA ORÇA IA</span>
      <h1>{heading}</h1>
      <p className="auth-intro">{mode === "signup" ? "Acesse seus orçamentos e organize seu trabalho em um só lugar." : mode === "recover" ? "Informe seu e-mail para receber um link seguro de redefinição." : mode === "update-password" ? "Escolha uma senha nova para proteger sua conta." : "Entre para continuar organizando seu negócio."}</p>
      {!supabaseConfigured && <div className="auth-config-warning" role="alert">Cadastro e login indisponíveis: configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local.</div>}
      {notice && <div className="form-message message-info" role="status">{notice}<button className="dismiss-notice" onClick={onClearNotice} aria-label="Fechar aviso">×</button></div>}
      <form className="auth-form" onSubmit={submit}>
        {mode === "signup" && <label>Nome completo<input autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Seu nome" /></label>}
        {mode !== "update-password" && <label>E-mail<input autoComplete="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@exemplo.com" /></label>}
        {(mode === "signin" || mode === "signup" || mode === "update-password") && <label>Senha<input autoComplete={mode === "signin" ? "current-password" : "new-password"} type="password" minLength="8" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo de 8 caracteres" /></label>}
        {(mode === "signup" || mode === "update-password") && <label>Confirmar senha<input autoComplete="new-password" type="password" minLength="8" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Digite a senha novamente" /></label>}
        {message && <div className={`form-message message-${messageType}`} role={messageType === "error" ? "alert" : "status"}>{message}</div>}
        <button className="button button-primary auth-submit" disabled={busy || !supabaseConfigured}>{busy ? "Aguarde…" : mode === "signup" ? "Criar conta" : mode === "recover" ? "Enviar link de recuperação" : mode === "update-password" ? "Salvar nova senha" : "Entrar"}</button>
      </form>
      {mode === "signin" && <div className="auth-links"><button onClick={() => { setMessage(""); setMode("recover"); }}>Esqueci minha senha</button><span>Não tem conta? <button onClick={() => { setMessage(""); setMode("signup"); }}>Criar conta</button></span></div>}
      {mode === "signup" && <div className="auth-links"><span>Já tem conta? <button onClick={() => { setMessage(""); setMode("signin"); }}>Entrar</button></span></div>}
      {(mode === "recover" || mode === "update-password") && <div className="auth-links"><button onClick={() => { setMessage(""); setMode("signin"); }}>Voltar para entrar</button></div>}
      <div className="auth-security"><AccountIcon name="shield" /> Sua sessão é gerenciada pelo Supabase Auth.</div>
    </div>
  </main>;
}

const menu = [
  ["overview", "Visão geral", "◫"],
  ["newQuote", "Criar orçamento", "＋"],
  ["quotes", "Meus orçamentos", "▤"],
  ["clients", "Meus clientes", "♙"],
  ["catalog", "Catálogo de serviços", "▦"],
  ["settings", "Configurações", "⚙"],
];
const statuses = [["draft", "Rascunho"], ["sent", "Enviado"], ["awaiting", "Aguardando resposta"], ["approved", "Aprovado"], ["rejected", "Recusado"]];
const formatMoney = (value) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value || 0));

function ProGate({ onCheckout, error, busy }) {
  return <div className="panel pro-gate"><span className="gate-icon"><AccountIcon name="shield" /></span><span className="eyebrow">ORÇA IA PRO</span><h2>Seus dados, organizados e seguros.</h2><p>Clientes, serviços e orçamentos ficam disponíveis após a confirmação do pagamento único de R$ 97,00.</p><button className="button button-primary" onClick={onCheckout} disabled={busy}>{busy ? "Abrindo checkout Kiwify…" : "Continuar para checkout Kiwify"} <AccountIcon name="arrow" /></button>{error && <p className="form-message message-error" role="alert">{error}</p>}<small>Use no checkout Kiwify o mesmo e-mail da sua conta Orça IA. O Pro é liberado após a confirmação do pagamento.</small></div>;
}

function BudgetTable({ budgets, onStatusChange, onDelete }) {
  if (!budgets.length) return <div className="empty-items"><div className="empty-icon"><AccountIcon name="file" /></div><strong>Nenhum orçamento salvo</strong><span>Crie uma proposta para iniciar seu histórico.</span></div>;
  return <div className="quote-table"><div className="table-head"><span>ORÇAMENTO / CLIENTE</span><span>STATUS</span><span>VALOR</span><span>DATA</span></div>{budgets.map((budget) => <div className="table-row" key={budget.id}><span><b>{budget.description || "Proposta de serviços"}</b><small>{budget.client_name || budget.client?.name || "Cliente não associado"}</small></span><span>{onStatusChange ? <select aria-label={`Status de ${budget.description}`} value={budget.status} onChange={(event) => onStatusChange(budget.id, event.target.value)}>{statuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select> : <i className={`status-dot ${budget.status}`} />}</span><strong>{formatMoney(budget.total)}</strong><span>{new Date(budget.created_at).toLocaleDateString("pt-BR")}{onDelete && <button className="table-delete" aria-label="Excluir orçamento" onClick={() => onDelete(budget.id)}>×</button>}</span></div>)}</div>;
}

function Dashboard({ data, onNavigate }) {
  const { profile, user, purchases, budgets, clients, services } = data;
  const isPro = profile.plan === "orca_ia_pro" && profile.access_status === "active";
  const paidPurchase = purchases.find((purchase) => purchase.payment_status === "paid");
  const total = budgets.reduce((sum, budget) => sum + Number(budget.total || 0), 0);
  const name = profile.full_name || user.email?.split("@")[0] || "profissional";
  return <div className="dashboard-body">
    <div className="workspace-welcome"><div><span className="eyebrow">VISÃO GERAL · SUA CONTA</span><h1>Olá, {name} <span>👋</span></h1><p>{user.email}</p></div><button className="button button-primary" onClick={() => onNavigate(isPro ? "newQuote" : "settings")}><AccountIcon name={isPro ? "plus" : "shield"} />{isPro ? "Novo orçamento" : "Ver plano Pro"}</button></div>
    <div className={`plan-status-banner ${isPro ? "plan-active" : ""}`}><span className="plan-status-dot" /><span><b>{isPro ? "Orça IA Pro ativo" : "Conta gratuita"}</b><small>{isPro ? paidPurchase ? `Acesso vitalício confirmado${paidPurchase.purchased_at ? ` · compra em ${new Date(paidPurchase.purchased_at).toLocaleDateString("pt-BR")}` : ""}` : "Acesso de teste ativo · nenhum pagamento registrado" : "A demonstração permanece gratuita. Ative o Pro para salvar e gerenciar seus dados."}</small></span>{!isPro && <button onClick={() => onNavigate("settings")}>Conhecer plano</button>}</div>
    <div className="stat-grid">{[["Orçamentos", String(budgets.length), "Salvos na sua conta", "file"], ["Clientes", String(clients.length), "Cadastro privado", "check"], ["Serviços", String(services.length), "No seu catálogo", "sparkle"], ["Valor orçado", formatMoney(total), "Total registrado", "arrow"]].map(([title, value, caption, icon]) => <div className="stat-card" key={title}><span className="stat-icon"><AccountIcon name={icon} /></span><span className="stat-label">{title}</span><strong>{value}</strong><small>{caption}</small></div>)}</div>
    <div className="dashboard-lower"><div className="panel recent-panel"><div className="panel-heading"><div><h3>Orçamentos recentes</h3><p>Histórico da sua conta</p></div><button className="text-link" onClick={() => onNavigate("quotes")}>Ver todos <AccountIcon name="arrow" /></button></div><BudgetTable budgets={budgets.slice(0, 5)} /></div><div className="panel overview-panel"><div className="panel-heading"><div><h3>Conta e plano</h3><p>Dados associados à sua sessão</p></div></div><div className="account-summary"><span>Nome</span><b>{profile.full_name || "Não informado"}</b><span>E-mail</span><b>{profile.email || user.email}</b><span>Plano</span><b>{isPro ? paidPurchase ? "Orça IA Pro · vitalício" : "Orça IA Pro · teste" : "Gratuito"}</b><span>Compra confirmada</span><b>{paidPurchase?.purchased_at ? new Date(paidPurchase.purchased_at).toLocaleDateString("pt-BR") : "Nenhuma"}</b></div><button className="text-link" onClick={() => onNavigate("settings")}>Configurações da conta <AccountIcon name="arrow" /></button></div></div>
  </div>;
}

export function AccountWorkspace({ user, onSignOut, onCheckout, checkoutError, checkoutBusy, QuoteBuilder }) {
  const [active, setActive] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [clientForm, setClientForm] = useState({ name: "", phone: "", email: "", address: "" });
  const [serviceForm, setServiceForm] = useState({ name: "", description: "", unit: "serviço", price: "" });
  const [editingClient, setEditingClient] = useState(null);
  const [editingService, setEditingService] = useState(null);
  const [profileForm, setProfileForm] = useState(null);
  const title = menu.find(([key]) => key === active)?.[1] || "Visão geral";
  const isPro = data?.profile?.plan === "orca_ia_pro" && data?.profile?.access_status === "active";
  const hasPaidPurchase = data?.purchases?.some((purchase) => purchase.payment_status === "paid") || false;

  async function refreshData(silent = false) {
    if (!silent) setLoading(true);
    setError("");
    try {
      const loaded = await loadAccountData();
      setData(loaded);
      setProfileForm({ fullName: loaded.profile.full_name || "", profession: loaded.profile.profession || "", phone: loaded.profile.phone || "", businessName: loaded.profile.business_name || "" });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refreshData(); }, [user.id]);

  useEffect(() => {
    if (data?.profile?.plan === "orca_ia_pro" && data?.profile?.access_status === "active") return undefined;
    const refreshQuietly = () => refreshData(true);
    const interval = window.setInterval(refreshQuietly, 30000);
    window.addEventListener("focus", refreshQuietly);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshQuietly);
    };
  }, [data?.profile?.plan, data?.profile?.access_status, user.id]);

  async function runAction(action, successMessage) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      await refreshData();
      setMessage(successMessage);
      return true;
    } catch (actionError) {
      setError(actionError.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveClient(event) {
    event.preventDefault();
    if (!clientForm.name.trim()) return setError("Informe o nome do cliente.");
    await runAction(async () => {
      await createClientRecord(clientForm);
      setClientForm({ name: "", phone: "", email: "", address: "" });
    }, "Cliente salvo com segurança na sua conta.");
  }

  async function saveService(event) {
    event.preventDefault();
    if (!serviceForm.name.trim()) return setError("Informe o nome do serviço.");
    await runAction(async () => {
      await createServiceRecord(serviceForm);
      setServiceForm({ name: "", description: "", unit: "serviço", price: "" });
    }, "Serviço salvo no seu catálogo.");
  }

  async function saveClientEdit(event) {
    event.preventDefault();
    if (!editingClient?.name.trim()) return setError("O nome do cliente é obrigatório.");
    if (await runAction(() => updateClientRecord(editingClient.id, editingClient), "Dados do cliente atualizados.")) {
      setEditingClient(null);
    }
  }

  async function saveServiceEdit(event) {
    event.preventDefault();
    if (!editingService?.name.trim()) return setError("O nome do serviço é obrigatório.");
    if (await runAction(() => updateServiceRecord(editingService.id, editingService), "Serviço atualizado.")) {
      setEditingService(null);
    }
  }

  async function changeStatus(id, status) {
    await runAction(() => updateBudgetStatus(id, status), "Status atualizado.");
  }

  async function removeBudget(id) {
    if (!window.confirm("Excluir este orçamento? Esta ação não pode ser desfeita.")) return;
    await runAction(() => removeBudgetRecord(id), "Orçamento removido.");
  }

  async function saveProfile(event) {
    event.preventDefault();
    await runAction(async () => {
      const profile = await updateAccountProfile(profileForm);
      setData((current) => ({ ...current, profile }));
    }, "Configurações atualizadas.");
  }

  function gate() {
    return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">ORÇA IA PRO</span><h1>Desbloqueie seus recursos.</h1><p>Seus dados ficam privados e disponíveis nos seus dispositivos após a confirmação do plano.</p></div></div><ProGate onCheckout={onCheckout} error={checkoutError} busy={checkoutBusy} /></div>;
  }

  function content() {
    if (loading) return <div className="loading-panel" role="status"><span className="loading-spinner" />Carregando seus dados com segurança…</div>;
    if (error && !data) return <div className="panel settings-panel"><p className="form-message message-error" role="alert">{error}</p><button className="button button-primary" onClick={refreshData}>Tentar novamente</button></div>;
    if (!data) return null;
    if (active === "overview") return <Dashboard data={data} onNavigate={setActive} />;
    if (!isPro && ["newQuote", "quotes", "clients", "catalog"].includes(active)) return gate();
    if (active === "newQuote") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">NOVO ORÇAMENTO</span><h1>Organize o próximo serviço.</h1><p>Revise escopo e preços; os dados são salvos na sua conta.</p></div></div><QuoteBuilder key={`builder-${data.clients.length}`} clients={data.clients} catalog={data.services} onSave={(values) => runAction(() => createBudgetRecord(values), "Orçamento salvo na sua conta.")} saving={busy} saveMessage={message} professionalNameDefault={data.profile.business_name || data.profile.full_name || ""} /></div>;
    if (active === "quotes") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">PROPOSTAS</span><h1>Meus orçamentos</h1><p>Altere o status e acompanhe suas propostas salvas.</p></div><button className="button button-primary" onClick={() => setActive("newQuote")}><AccountIcon name="plus" /> Novo orçamento</button></div><div className="panel full-panel"><BudgetTable budgets={data.budgets} onStatusChange={changeStatus} onDelete={removeBudget} /></div></div>;
    if (active === "clients") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">RELACIONAMENTO</span><h1>Meus clientes</h1><p>Os clientes cadastrados pertencem exclusivamente à sua conta.</p></div></div><div className="panel client-panel"><h3>Adicionar cliente</h3><form className="client-form expanded-form" onSubmit={saveClient}><label>Nome<input required value={clientForm.name} onChange={(event) => setClientForm({ ...clientForm, name: event.target.value })} placeholder="Nome do cliente" /></label><label>Telefone<input value={clientForm.phone} onChange={(event) => setClientForm({ ...clientForm, phone: event.target.value })} placeholder="(00) 00000-0000" /></label><label>E-mail<input type="email" value={clientForm.email} onChange={(event) => setClientForm({ ...clientForm, email: event.target.value })} placeholder="cliente@exemplo.com" /></label><label>Endereço<input value={clientForm.address} onChange={(event) => setClientForm({ ...clientForm, address: event.target.value })} placeholder="Opcional" /></label><button className="button button-primary" disabled={busy}>Salvar cliente</button></form>{message && <p className="form-message message-success" role="status">{message}</p>}{error && <p className="form-message message-error" role="alert">{error}</p>}{data.clients.length ? <div className="client-list">{data.clients.map((client) => editingClient?.id === client.id ? <form className="client-edit-form" key={client.id} onSubmit={saveClientEdit}><input aria-label="Nome do cliente" required value={editingClient.name} onChange={(event) => setEditingClient({ ...editingClient, name: event.target.value })} /><input aria-label="Telefone do cliente" value={editingClient.phone || ""} onChange={(event) => setEditingClient({ ...editingClient, phone: event.target.value })} /><input aria-label="E-mail do cliente" type="email" value={editingClient.email || ""} onChange={(event) => setEditingClient({ ...editingClient, email: event.target.value })} /><input aria-label="Endereço do cliente" value={editingClient.address || ""} onChange={(event) => setEditingClient({ ...editingClient, address: event.target.value })} /><button className="button button-primary" disabled={busy}>Salvar</button><button type="button" className="client-remove" onClick={() => setEditingClient(null)}>Cancelar</button></form> : <div className="client-row" key={client.id}><span className="avatar">{client.name.slice(0, 1).toUpperCase()}</span><span><b>{client.name}</b><small>{[client.phone, client.email, client.address].filter(Boolean).join(" · ") || "Sem detalhes"}</small></span><button className="client-remove" onClick={() => setEditingClient({ ...client })}>Editar</button><button aria-label={`Remover ${client.name}`} onClick={() => runAction(() => removeClientRecord(client.id), "Cliente removido.")}>Remover</button></div>)}</div> : <div className="empty-items"><div className="empty-icon"><AccountIcon name="file" /></div><strong>Nenhum cliente cadastrado</strong><span>Adicione clientes para associá-los aos orçamentos.</span></div>}</div></div>;
    if (active === "catalog") return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">SERVIÇOS</span><h1>Catálogo de serviços</h1><p>Cadastre seus serviços e seus próprios preços.</p></div></div><div className="panel catalog-panel"><form className="client-form expanded-form" onSubmit={saveService}><label>Nome do serviço<input required value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} placeholder="Ex.: instalação de tomada" /></label><label>Descrição<input value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} placeholder="Detalhes do serviço" /></label><label>Unidade<input value={serviceForm.unit} onChange={(event) => setServiceForm({ ...serviceForm, unit: event.target.value })} /></label><label>Preço unitário<input type="number" min="0" step="0.01" value={serviceForm.price} onChange={(event) => setServiceForm({ ...serviceForm, price: event.target.value })} placeholder="Opcional" /></label><button className="button button-primary" disabled={busy}>Salvar serviço</button></form>{message && <p className="form-message message-success" role="status">{message}</p>}{error && <p className="form-message message-error" role="alert">{error}</p>}{data.services.map((service) => editingService?.id === service.id ? <form className="client-edit-form" key={service.id} onSubmit={saveServiceEdit}><input aria-label="Nome do serviço" required value={editingService.name} onChange={(event) => setEditingService({ ...editingService, name: event.target.value })} /><input aria-label="Descrição do serviço" value={editingService.description || ""} onChange={(event) => setEditingService({ ...editingService, description: event.target.value })} /><input aria-label="Unidade do serviço" value={editingService.unit} onChange={(event) => setEditingService({ ...editingService, unit: event.target.value })} /><input aria-label="Preço do serviço" type="number" min="0" step="0.01" value={editingService.price ?? ""} onChange={(event) => setEditingService({ ...editingService, price: event.target.value })} /><button className="button button-primary" disabled={busy}>Salvar</button><button type="button" className="client-remove" onClick={() => setEditingService(null)}>Cancelar</button></form> : <div className="catalog-row" key={service.id}><span className="quick-icon"><AccountIcon name="file" /></span><span><b>{service.name}</b><small>{service.description || `Unidade: ${service.unit}`}</small></span><span className="catalog-price">{service.price == null ? "Preço não definido" : formatMoney(service.price)}</span><button className="client-remove" onClick={() => setEditingService({ ...service, price: service.price == null ? "" : String(service.price) })}>Editar</button><button className="client-remove" onClick={() => runAction(() => removeServiceRecord(service.id), "Serviço removido.")}>Remover</button></div>)}{!data.services.length && <div className="empty-items"><div className="empty-icon"><AccountIcon name="file" /></div><strong>Seu catálogo está vazio</strong><span>Adicione os serviços que você realiza.</span></div>}</div></div>;
    return <div className="workspace-tool"><div className="workspace-welcome"><div><span className="eyebrow">SUA CONTA</span><h1>Configurações</h1><p>Atualize seus dados e consulte o status do acesso.</p></div></div><div className="panel settings-panel"><div className="settings-notice"><span className={`settings-status ${isPro ? "connected" : ""}`} /><div><h3>{isPro ? "Orça IA Pro ativo" : "Conta gratuita"}</h3><p>{isPro && !hasPaidPurchase ? "Acesso de teste ativado manualmente; nenhum pagamento foi registrado." : "O acesso Pro é controlado no servidor após a confirmação do pagamento pelo webhook assinado."}</p></div></div><form className="profile-form" onSubmit={saveProfile}><label>Nome completo<input required value={profileForm?.fullName || ""} onChange={(event) => setProfileForm({ ...profileForm, fullName: event.target.value })} /></label><label>E-mail da conta<input value={data.profile.email || user.email || ""} disabled /></label><label>Profissão<input value={profileForm?.profession || ""} onChange={(event) => setProfileForm({ ...profileForm, profession: event.target.value })} placeholder="Ex.: eletricista" /></label><label>Telefone<input value={profileForm?.phone || ""} onChange={(event) => setProfileForm({ ...profileForm, phone: event.target.value })} /></label><label>Nome da empresa<input value={profileForm?.businessName || ""} onChange={(event) => setProfileForm({ ...profileForm, businessName: event.target.value })} /></label><button className="button button-primary" disabled={busy || !profileForm}>Salvar configurações</button></form>{message && <p className="form-message message-success" role="status">{message}</p>}{error && <p className="form-message message-error" role="alert">{error}</p>}<div className="purchase-history"><h3>Histórico de compras</h3>{data.purchases.length ? data.purchases.map((purchase) => <div className="purchase-row" key={purchase.id}><span>{purchase.payment_status === "paid" ? "Pagamento confirmado" : `Pagamento ${purchase.payment_status}`}</span><b>{formatMoney(purchase.amount_paid)}</b><small>{purchase.purchased_at ? new Date(purchase.purchased_at).toLocaleDateString("pt-BR") : "Aguardando confirmação"}</small></div>) : <p>Nenhuma compra registrada.</p>}</div>{!isPro &&     <ProGate onCheckout={onCheckout} error={checkoutError} busy={checkoutBusy} />}<button className="button button-outline signout-button" onClick={onSignOut}>Sair da conta</button></div></div>;
  }

  return <div className="workspace">
    <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}><div className="sidebar-brand"><AuthBrand /><button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Fechar menu">×</button></div><div className="sidebar-profile"><div className="profile-avatar">{(data?.profile.full_name || user.email || "U").slice(0, 1).toUpperCase()}</div><div><b>{data?.profile.full_name || "Sua conta"}</b><span>{user.email}</span></div><span className="profile-chevron">{isPro ? "PRO" : "·"}</span></div><span className="sidebar-label">MENU PRINCIPAL</span><nav className="sidebar-nav" aria-label="Menu do painel">{menu.map(([key, label, icon]) => <button key={key} className={active === key ? "active" : ""} onClick={() => { setActive(key); setSidebarOpen(false); }}><span className="nav-icon">{icon}</span>{label}{key === "quotes" && data?.budgets.length > 0 && <span className="nav-count">{data.budgets.length}</span>}</button>)}</nav><div className="sidebar-spacer" /><div className="sidebar-plan"><span className="plan-orbit"><AccountIcon name="sparkle" /></span><b>{isPro ? "Orça IA Pro ativo" : "Plano gratuito"}</b><p>{isPro ? hasPaidPurchase ? "Acesso vitalício confirmado." : "Acesso de teste · sem pagamento." : "Pagamento único de R$ 97,00."}</p>{!isPro && <button onClick={onCheckout}>Conhecer o plano <AccountIcon name="arrow" /></button>}</div><button className="sidebar-logout" onClick={onSignOut}>↪ Sair da conta</button><div className="sidebar-footer"><span className="online-dot" /> Conectado com segurança</div></aside>
    {sidebarOpen && <button className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Fechar menu" />}
    <div className="workspace-main"><header className="workspace-header"><div className="workspace-header-left"><button className="workspace-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu"><AccountIcon name="menu" /></button><span>Painel</span><i>/</i><b>{title}</b></div><div className="workspace-header-right"><span className="preview-mode"><span /> {isPro ? "ORÇA IA PRO" : "CONTA GRATUITA"}</span><button className="header-avatar" aria-label="Conta">{(data?.profile.full_name || user.email || "U").slice(0, 1).toUpperCase()}</button></div></header><main className="workspace-content">{content()}</main><footer className="workspace-bottom"><span>Orça IA · Conta autenticada</span><span>Seus registros são protegidos por políticas RLS</span></footer></div>
  </div>;
}
