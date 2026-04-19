import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Send, 
  Calendar, 
  FileText, 
  History, 
  PieChart, 
  Settings as SettingsIcon, 
  Trash2, 
  CheckCircle2,
  AlertCircle,
  Bot,
  User,
  MessageSquare,
  ChevronRight,
  Loader2,
  Key,
  ShieldAlert,
  RefreshCw,
  Edit2,
  TrendingUp,
  TrendingDown,
  Save
} from 'lucide-react';

/**
 * MEMO DAILY - Agente de IA Multi-Provider (v2.0)
 * Adicionado: Suporte a Receitas e Edição de Registros.
 */

const RECORDS_KEY = 'memo_daily_records';
const SETTINGS_KEY = 'memo_daily_settings';
const CHAT_KEY = 'memo_daily_messages';

const envApiKey = "";

const App = () => {
  const [records, setRecords] = useState([]);
  const [messages, setMessages] = useState([]);
  const [view, setView] = useState('chat');
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [lastApiError, setLastApiError] = useState(null);
  const [settings, setSettings] = useState({ apiKey: '', model: 'gemini-1.5-flash' });
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [filterType, setFilterType] = useState('todos');
  const [filterDate, setFilterDate] = useState('');
  const [reportMonth, setReportMonth] = useState(new Date().toISOString().slice(0, 7));
  const [showNoApiModal, setShowNoApiModal] = useState(false);
  const [pendingUserText, setPendingUserText] = useState(null);

  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const savedRecords = localStorage.getItem(RECORDS_KEY);
    if (savedRecords) setRecords(JSON.parse(savedRecords));

    const savedMessages = localStorage.getItem(CHAT_KEY);
    if (savedMessages) {
      setMessages(JSON.parse(savedMessages));
    } else {
      setMessages([{
        id: 'welcome',
        role: 'assistant',
        content: 'Olá! Sou o seu assistente MemoDaily. Agora eu entendo receitas (ganhos) e despesas (gastos). Você também pode editar seus dados na aba Dados caso eu me engane!',
        timestamp: new Date().toISOString()
      }]);
    }

    const savedSettings = localStorage.getItem(SETTINGS_KEY);
    if (savedSettings) {
      setSettings(JSON.parse(savedSettings));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  }, [records]);

  useEffect(() => {
    localStorage.setItem(CHAT_KEY, JSON.stringify(messages));
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  // Auto-focus no input quando termina o processamento da IA
  useEffect(() => {
    if (!isTyping && view === 'chat') {
      inputRef.current?.focus();
    }
  }, [isTyping, view]);

  const filteredHistory = useMemo(() => {
    return records.filter(r => {
      const matchType = filterType === 'todos' || r.tipo === filterType;
      const matchDate = !filterDate || r.data === filterDate;
      return matchType && matchDate;
    });
  }, [records, filterType, filterDate]);

  const monthlyReport = useMemo(() => {
    const periodRecords = records.filter(r => r.data.startsWith(reportMonth));
    const expensesList = periodRecords.filter(r => r.tipo === 'gasto');
    const incomeList = periodRecords.filter(r => r.tipo === 'receita');
    const totalExpenses = expensesList.reduce((acc, curr) => acc + curr.valor, 0);
    const totalIncome = incomeList.reduce((acc, curr) => acc + curr.valor, 0);
    return { 
      expensesList, 
      incomeList, 
      totalExpenses, 
      totalIncome,
      balance: totalIncome - totalExpenses
    };
  }, [records, reportMonth]);

  const fetchWithBackoff = async (url, options) => {
    const response = await fetch(url, options);
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const msg = errorData.error?.message || errorData.error || response.statusText;
      throw { status: response.status, message: typeof msg === 'string' ? msg : JSON.stringify(msg) };
    }
    return await response.json();
  };

  // Heurística simples para extrair tipo/valor/data/hora a partir do texto em português
  const parseTextToRecord = (text) => {
    const now = new Date();
    const lower = text.toLowerCase();
    // detectar valor: números seguidos por 'reais' ou 'r$' ou apenas número
    const moneyRegex = /(?:r\$|reais?|rs\.?|\b)(?:\s*)?([0-9]+(?:[.,][0-9]{1,2})?)/i;
    const m = text.match(moneyRegex);
    let valor = 0;
    if (m && m[1]) {
      valor = parseFloat(m[1].replace(',', '.')) || 0;
    } else {
      // também aceitar números soltos
      const num = text.match(/\b([0-9]+(?:[.,][0-9]{1,2})?)\b/);
      if (num) valor = parseFloat(num[1].replace(',', '.')) || 0;
    }

    // detectar tipo por palavras-chave
    const gastoKeywords = ['gastei','gasto','paguei','paguei','pagar','paguei','paguei','custou','custo','cort','cortei','barbeiro','cabeleireiro','uber','taxi','gasolina','compr']
      .map(s => s.toLowerCase());
    const receitaKeywords = ['recebi','recebido','receita','ganhei','ganho','salario','salário','pix','transferi','deposito','caíu','caiu'];
    const notaKeywords = ['anote','anota','anotação','anotar','anoto','registra','registro','anota aí','anotação aqui','escreve','escrever'];

    const hasGasto = gastoKeywords.some(k => lower.includes(k));
    const hasReceita = receitaKeywords.some(k => lower.includes(k));
    const hasNotaKeyword = notaKeywords.some(k => lower.includes(k));

    let tipo = '';
    if (hasGasto && !hasReceita) tipo = 'gasto';
    else if (hasReceita && !hasGasto) tipo = 'receita';
    else if (hasNotaKeyword) tipo = 'nota';
    else if (valor > 0) {
      // se tiver valor e palavras como 'gastei' ausente, inferir gasto por padrões (ex: "Gastei 30")
      if (/gastei|paguei|custou|gasto|gaste/gi.test(lower)) tipo = 'gasto';
      else if (/recebi|ganhei|salari|pix|deposito/gi.test(lower)) tipo = 'receita';
      else tipo = 'evento';
    }

    const descricao = text;
    const data = lower.includes('ontem') ? new Date(Date.now() - 24*60*60*1000).toISOString().split('T')[0] : now.toISOString().split('T')[0];
    const hora = now.toTimeString().slice(0,5);

    return { tipo, descricao, valor, data, hora };
  };

  // Corrige registros existentes classificados como 'nota' quando a heurística detecta gasto/receita
  const fixMisclassifiedRecords = () => {
    let fixed = 0;
    const updated = records.map(r => {
      if (r.tipo === 'nota') {
        const parsed = parseTextToRecord(r.raw || r.descricao || '');
        if (parsed.tipo !== 'nota') {
          fixed++;
          return { ...r, tipo: parsed.tipo, valor: parsed.valor || r.valor || 0 };
        }
      }
      return r;
    });
    if (fixed > 0) {
      setRecords(updated);
      setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: `✅ Corrigidos ${fixed} registros automaticamente.`, timestamp: new Date().toISOString() }]);
    } else {
      setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: 'ℹ️ Nenhum registro candidato para correção automático encontrado.', timestamp: new Date().toISOString() }]);
    }
  };

  const processWithAI = async (text) => {
    const activeKey = settings.apiKey || envApiKey;

    // Se não houver chave, abrir modal bonito perguntando se quer prosseguir sem IA
    if (!activeKey) {
      setPendingUserText(text);
      setShowNoApiModal(true);
      return;
    }

    setIsTyping(true);
    setLastApiError(null);
    const now = new Date();

    try {
      // montar prompt similar ao original para instruir o modelo a responder em JSON
      const dateContext = `Hoje é ${now.toISOString().split('T')[0]} (${now.toLocaleDateString('pt-BR', { weekday: 'long' })}). Hora atual: ${now.toTimeString().slice(0, 5)}.`;
      const systemPrompt = `Você é o Agente MemoDaily. Extraia dados e responda apenas em JSON puro. Contexto: ${dateContext} Categorias aceitas: 'gasto' (despesa/pagamento), 'receita' (ganho/salário/pix recebido), 'evento', 'nota'. Regras: - Se for gasto (pagou, comprou, custou), tipo = 'gasto'. - Se for ganho (recebi, salário, caiu na conta), tipo = 'receita'. - Extraia o valor numérico sempre que houver dinheiro envolvido. - Responda no JSON: { "tipo": "gasto"|"receita"|"evento"|"nota", "descricao": "resumo", "valor": número, "data": "YYYY-MM-DD", "hora": "HH:mm", "botResponse": "confirmação" }`;

      // escolher endpoint
      let url = '';
      const headers = { 'Content-Type': 'application/json' };

      if (settings.model.includes('gemini')) {
        // usar endpoint Google Generative Language (key query param)
        url = `https://generativelanguage.googleapis.com/v1beta/models/${settings.model}:generateContent?key=${activeKey}`;
      } else if (settings.model.includes('grok')) {
        url = `https://api.x.ai/v1/chat/completions`;
        headers['Authorization'] = `Bearer ${activeKey}`;
      } else {
        // presumir Groq/OpenAI compatible endpoint
        url = `https://api.groq.com/openai/v1/chat/completions`;
        headers['Authorization'] = `Bearer ${activeKey}`;
      }

      let payload;
      if (settings.model.includes('gemini')) {
        payload = {
          contents: [{ parts: [{ text: `Entrada: "${text}"` }] }],
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
        };
      } else {
        payload = {
          model: settings.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: text }
          ],
          temperature: 0.1
        };
      }

      // executar chamada
      const result = await fetchWithBackoff(url, { method: 'POST', headers, body: JSON.stringify(payload) });

      // interpretar resposta
      let aiData = null;
      if (settings.model.includes('gemini')) {
        const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text;
        try { aiData = JSON.parse(responseText); } catch { aiData = { descricao: responseText, botResponse: responseText, tipo: 'nota', valor: 0 }; }
      } else {
        // groq/openai style
        const replyText = result.choices?.[0]?.message?.content || result.choices?.[0]?.text || '';
        try { aiData = JSON.parse(replyText); } catch { aiData = { descricao: replyText, botResponse: replyText, tipo: 'nota', valor: 0 }; }
      }

      // se parsing falhar ou sem informações essenciais, usar heurística como fallback
      if (!aiData || (!aiData.tipo && !aiData.descricao)) {
        const parsed = parseTextToRecord(text);
        aiData = { ...parsed, botResponse: 'Classificação via heurística (fallback).' };
      }

      // se não conseguir classificar com confiança, não registrar
      if (!aiData.tipo) {
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: '❓ Não consegui classificar este texto. Tente ser mais específico: "Gastei 50 reais", "Anote que...", "Recebi meu salário", etc.',
          timestamp: new Date().toISOString()
        }]);
      } else {
        const newRecord = {
          id: crypto.randomUUID(),
          tipo: aiData.tipo,
          descricao: aiData.descricao || text,
          valor: typeof aiData.valor === 'number' ? aiData.valor : (parseFloat(aiData.valor) || 0),
          data: aiData.data || now.toISOString().split('T')[0],
          hora: aiData.hora || now.toTimeString().slice(0, 5),
          raw: text
        };
        setRecords(prev => [newRecord, ...prev]);

        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: aiData.botResponse || aiData.descricao || 'Registro criado.',
          timestamp: new Date().toISOString()
        }]);
      }
    } catch (error) {
      // em caso de erro de rede ou parsing, fallback para heurística e notificar
      const parsed = parseTextToRecord(text);
      const now = new Date();
      
      if (!parsed.tipo) {
        // não conseguiu classificar, apenas notificar
        setLastApiError(error.message || String(error));
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `❌ Falha na chamada à IA: ${error.message || error}. Não consegui classificar via heurística local. Tente ser mais específico.`,
          timestamp: new Date().toISOString()
        }]);
      } else {
        const newRecord = {
          id: crypto.randomUUID(),
          tipo: parsed.tipo,
          descricao: parsed.descricao || text,
          valor: parsed.valor || 0,
          data: parsed.data || now.toISOString().split('T')[0],
          hora: parsed.hora || now.toTimeString().slice(0,5),
          raw: text
        };
        setRecords(prev => [newRecord, ...prev]);
        setLastApiError(error.message || String(error));
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `❌ Falha na chamada à IA: ${error.message || error}. Usei heurística local como fallback.`,
          timestamp: new Date().toISOString()
        }]);
      }
    } finally {
      setIsTyping(false);
    }
  };

  // Handlers para o modal "continuar sem API"
  const handleNoApiConfirm = () => {
    if (!pendingUserText) {
      setShowNoApiModal(false);
      return;
    }
    setShowNoApiModal(false);
    const text = pendingUserText;
    setPendingUserText(null);
    const parsed = parseTextToRecord(text);
    const now = new Date();
    
    if (!parsed.tipo) {
      setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: '⚠️ Prosseguindo sem API key — usando heurística local.', timestamp: new Date().toISOString() }]);
      setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: '❓ Não consegui classificar este texto. Tente ser mais específico: "Gastei 50 reais", "Anote que...", "Recebi meu salário", etc.', timestamp: new Date().toISOString() }]);
    } else {
      setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: '⚠️ Prosseguindo sem API key — usando heurística local. Resultados podem conter imprecisões.', timestamp: new Date().toISOString() }]);
      const newRecord = {
        id: crypto.randomUUID(),
        tipo: parsed.tipo,
        descricao: parsed.descricao || text,
        valor: parsed.valor || 0,
        data: parsed.data || now.toISOString().split('T')[0],
        hora: parsed.hora || now.toTimeString().slice(0,5),
        raw: text
      };
      setRecords(prev => [newRecord, ...prev]);
      setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: parsed.tipo === 'nota' ? 'Registro salvo (nota).' : `Registro salvo como ${parsed.tipo} — R$ ${parsed.valor.toFixed(2)}`, timestamp: new Date().toISOString() }]);
    }
  };

  const handleNoApiCancel = () => {
    setShowNoApiModal(false);
    setPendingUserText(null);
    setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: 'Ok — abrindo Ajustes para você colar sua API key.', timestamp: new Date().toISOString() }]);
    setView('settings');
  };

  // Gera um resumo do dia (somente registros locais) - usado pelo comando /daily
  const generateDailySummary = () => {
    const escapeHtml = (unsafe) => {
      return String(unsafe)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\"/g, '&quot;')
        .replace(/'/g, '&#039;');
    };

    const today = new Date().toISOString().split('T')[0];
    const todays = records.filter(r => r.data === today || (r.data && r.data.startsWith(today)));
    if (todays.length === 0) return 'Nenhum registro para hoje.';

    const expenses = todays.filter(r => r.tipo === 'gasto');
    const incomes = todays.filter(r => r.tipo === 'receita');
    const events = todays.filter(r => r.tipo === 'evento');
    const notes = todays.filter(r => r.tipo === 'nota');

    const totalExpenses = expenses.reduce((s, it) => s + (Number(it.valor) || 0), 0);
    const totalIncome = incomes.reduce((s, it) => s + (Number(it.valor) || 0), 0);

    let out = `<div class="daily-summary">`;
    out += `<h3 class="text-lg font-bold">Resumo de hoje — ${today}</h3>`;
    out += `<div class="my-3 border-t border-gray-100"></div>`;

    out += `<section class="mb-3">`;
    out += `<h4 class="text-sm font-bold mb-1">📥 Receitas (${incomes.length}) — Total: R$ ${totalIncome.toFixed(2)}</h4>`;
    if (incomes.length > 0) {
      out += `<ul class="list-disc ml-5 text-sm text-gray-700">`;
      incomes.forEach(i => { out += `<li>${escapeHtml(i.descricao)} • <span class="font-mono">${escapeHtml(i.hora || '')}</span> • <strong class="text-green-600">+R$ ${Number(i.valor || 0).toFixed(2)}</strong></li>`; });
      out += `</ul>`;
    } else {
      out += `<p class="text-sm text-gray-500 italic">Sem receitas.</p>`;
    }
    out += `</section>`;

    out += `<section class="mb-3">`;
    out += `<h4 class="text-sm font-bold mb-1">📤 Despesas (${expenses.length}) — Total: R$ ${totalExpenses.toFixed(2)}</h4>`;
    if (expenses.length > 0) {
      out += `<ul class="list-disc ml-5 text-sm text-gray-700">`;
      expenses.forEach(e => { out += `<li>${escapeHtml(e.descricao)} • <span class="font-mono">${escapeHtml(e.hora || '')}</span> • <strong class="text-red-600">-R$ ${Number(e.valor || 0).toFixed(2)}</strong></li>`; });
      out += `</ul>`;
    } else {
      out += `<p class="text-sm text-gray-500 italic">Sem despesas.</p>`;
    }
    out += `</section>`;

    out += `<section class="mb-3">`;
    out += `<h4 class="text-sm font-bold mb-1">📅 Eventos (${events.length})</h4>`;
    if (events.length > 0) {
      out += `<ul class="list-disc ml-5 text-sm text-gray-700">`;
      events.forEach(ev => { out += `<li>${escapeHtml(ev.descricao)} • <span class="font-mono">${escapeHtml(ev.hora || '')}</span></li>`; });
      out += `</ul>`;
    } else {
      out += `<p class="text-sm text-gray-500 italic">Sem eventos.</p>`;
    }
    out += `</section>`;

    out += `<section class="mb-3">`;
    out += `<h4 class="text-sm font-bold mb-1">📝 Notas (${notes.length})</h4>`;
    if (notes.length > 0) {
      out += `<ul class="list-disc ml-5 text-sm text-gray-700">`;
      notes.forEach(n => { out += `<li>${escapeHtml(n.descricao)} • <span class="font-mono">${escapeHtml(n.hora || '')}</span></li>`; });
      out += `</ul>`;
    } else {
      out += `<p class="text-sm text-gray-500 italic">Sem notas.</p>`;
    }
    out += `</section>`;

    out += `<div class="my-2 border-t border-gray-100"></div>`;
    out += `<p class="text-sm font-bold">Saldo do dia: <span class="ml-2">R$ ${(totalIncome - totalExpenses).toFixed(2)}</span></p>`;
    out += `</div>`;
    return out;
  };

  const handleSendMessage = (e) => {
    e?.preventDefault?.();
    if (!inputValue.trim() || isTyping) return;
    const text = inputValue.trim();
    setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'user', content: text, timestamp: new Date().toISOString() }]);
    setInputValue('');
    
    // Focus no input após enviar
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

    // detectar comando /daily ou solicitações explícitas de resumo do dia
    const lc = text.toLowerCase();
    const isDailyCmd = text.trim().startsWith('/daily') || lc === 'resumo do dia' || lc === 'resumo hoje' || lc === 'o que registrei hoje' || (lc.includes('resumo') && lc.includes('hoje'));
    if (isDailyCmd) {
      const summary = generateDailySummary();
      setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: summary, isHtml: true, timestamp: new Date().toISOString() }]);
      return;
    }

    processWithAI(text);
  };

  const handleStartEdit = (record) => {
    setEditingId(record.id);
    setEditForm({ ...record });
  };

  const handleSaveEdit = () => {
    setRecords(records.map(r => r.id === editingId ? editForm : r));
    setEditingId(null);
    setEditForm(null);
  };

  const NavItem = ({ id, icon: Icon, label }) => (
    <button
      onClick={() => setView(id)}
      className={`w-full flex flex-col items-center justify-center py-4 transition-all border-l-4 ${
        view === id ? 'text-blue-600 border-blue-600 bg-blue-50/30' : 'text-gray-400 border-transparent hover:text-gray-600'
      }`}
    >
      <Icon size={24} />
      <span className="text-[10px] mt-1.5 font-bold uppercase tracking-widest">{label}</span>
    </button>
  );

  const RecordItem = ({ item, showDate = false }) => {
    const isEditing = editingId === item.id;
    if (isEditing) {
      return (
        <div className="py-4 border-b border-gray-100 animate-in fade-in space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input 
              className="text-xs p-2 bg-gray-50 rounded border border-gray-200"
              value={editForm.descricao}
              onChange={e => setEditForm({...editForm, descricao: e.target.value})}
              placeholder="Descrição"
            />
            <select 
              className="text-xs p-2 bg-gray-50 rounded border border-gray-200"
              value={editForm.tipo}
              onChange={e => setEditForm({...editForm, tipo: e.target.value})}
            >
              <option value="gasto">Gasto</option>
              <option value="receita">Receita</option>
              <option value="evento">Evento</option>
              <option value="nota">Nota</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input 
              type="number"
              className="text-xs p-2 bg-gray-50 rounded border border-gray-200"
              value={editForm.valor}
              onChange={e => setEditForm({...editForm, valor: parseFloat(e.target.value) || 0})}
              placeholder="Valor"
            />
            <input 
              type="date"
              className="text-xs p-2 bg-gray-50 rounded border border-gray-200"
              value={editForm.data}
              onChange={e => setEditForm({...editForm, data: e.target.value})}
            />
            <input 
              type="time"
              className="text-xs p-2 bg-gray-50 rounded border border-gray-200"
              value={editForm.hora}
              onChange={e => setEditForm({...editForm, hora: e.target.value})}
            />
          </div>
          <div className="flex gap-2">
            <button 
              onClick={handleSaveEdit}
              className="flex-1 bg-green-600 text-white py-2 rounded text-[10px] font-bold uppercase flex items-center justify-center gap-1"
            >
              <Save size={12} /> Salvar
            </button>
            <button 
              onClick={() => setEditingId(null)}
              className="bg-gray-200 text-gray-600 px-4 py-2 rounded text-[10px] font-bold uppercase"
            >
              Cancelar
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between py-4 border-b border-gray-50 last:border-0 group text-left">
        <div className="flex items-center gap-4">
          <div className={`p-2.5 rounded-xl ${
            item.tipo === 'gasto' ? 'bg-red-50 text-red-500' :
            item.tipo === 'receita' ? 'bg-green-50 text-green-600' :
            item.tipo === 'evento' ? 'bg-blue-50 text-blue-500' : 'bg-amber-50 text-amber-500'
          }`}>
            {item.tipo === 'gasto' ? <TrendingDown size={18} /> : 
             item.tipo === 'receita' ? <TrendingUp size={18} /> :
             item.tipo === 'evento' ? <Calendar size={18} /> : <FileText size={18} />}
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-800 capitalize leading-tight">
              {item.descricao}
            </p>
            <div className="flex items-center gap-2 text-[11px] text-gray-400 mt-1">
              {showDate && <span className="bg-gray-100 px-1.5 py-0.5 rounded font-mono">{item.data.split('-').reverse().join('/')}</span>}
              <span>{item.hora}</span>
              {(item.tipo === 'gasto' || item.tipo === 'receita') && (
                <span className={`font-bold ml-1 ${item.tipo === 'receita' ? 'text-green-600' : 'text-red-600'}`}>
                  {item.tipo === 'receita' ? '+' : '-'} R$ {item.valor.toFixed(2)}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => handleStartEdit(item)}
            className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-blue-500 transition-all"
          >
            <Edit2 size={16} />
          </button>
          <button 
            onClick={() => setRecords(records.filter(r => r.id !== item.id))} 
            className="opacity-0 group-hover:opacity-100 p-2 text-gray-300 hover:text-red-500 transition-all"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FBFBFB] text-gray-900 font-sans pb-24 md:pb-0 md:pl-24">
      <nav className="hidden md:flex fixed left-0 top-0 h-full w-24 bg-white border-r border-gray-100 flex-col items-center py-10 z-50">
        <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center mb-10 shadow-xl shadow-blue-100">
          <Bot className="text-white" size={28} />
        </div>
        <div className="flex flex-col flex-1 w-full">
          <NavItem id="chat" icon={MessageSquare} label="Chat" />
          <NavItem id="history" icon={History} label="Dados" />
          <NavItem id="reports" icon={PieChart} label="Mês" />
          <div className="mt-auto mb-4">
            <NavItem id="settings" icon={SettingsIcon} label="Ajustes" />
          </div>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto min-h-screen flex flex-col pt-4 md:pt-10 px-4 pb-14">
        {view === 'chat' && (
          <div className="flex-1 flex flex-col h-full relative max-h-screen">
            <div className="flex-1 overflow-y-auto px-2 py-8 space-y-6 scrollbar-hide">
              {messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in`}>
                  <div className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${msg.role === 'user' ? 'bg-gray-200 text-gray-500' : 'bg-blue-600 text-white'}`}>
                      {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                    </div>
                    <div className="text-left">
                      <div className={`p-4 rounded-3xl text-sm shadow-sm ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-tr-none' : msg.isWarning ? 'bg-amber-50 border border-amber-100 text-amber-900 rounded-tl-none' : 'bg-white border border-gray-100 text-gray-800 rounded-tl-none'}`}>
                        {msg.isWarning && <ShieldAlert size={14} className="mb-2 text-amber-600 inline-block mr-2" />}
                        {msg.isHtml ? (
                          <div className="prose prose-sm text-sm" dangerouslySetInnerHTML={{ __html: msg.content }} />
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="flex justify-start animate-pulse p-4">
                  <Loader2 size={16} className="animate-spin text-blue-600" />
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="p-4 bg-transparent sticky bottom-0 w-full pb-20 md:pb-10">
              <form onSubmit={handleSendMessage} className="bg-white border border-gray-100 rounded-3xl p-2 shadow-2xl flex items-center gap-2">
                <input ref={inputRef} type="text" placeholder="Recebi 3000 de salário / Gastei 40 com café..." className="flex-1 bg-transparent border-none focus:ring-0 text-sm px-4 py-3" value={inputValue} onChange={(e) => setInputValue(e.target.value)} disabled={isTyping} />
                <button type="submit" disabled={!inputValue.trim() || isTyping} className="p-3 bg-blue-600 text-white rounded-2xl active:scale-95 transition-transform">
                  <Send size={18} />
                </button>
              </form>
            </div>
          </div>
        )}

        {view === 'history' && (
          <div className="animate-in fade-in pb-20 text-left">
            <h2 className="text-3xl font-black mb-8 tracking-tight">Memória Estruturada</h2>
            <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm mb-8 flex flex-wrap gap-4">
              <div className="flex-1 min-w-[140px]">
                <label className="text-[10px] font-black text-gray-400 uppercase mb-2 block tracking-widest">Filtrar Tipo</label>
                <select 
                  className="w-full text-sm border-none bg-gray-50 rounded-xl p-3 focus:ring-0 font-medium cursor-pointer"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                >
                  <option value="todos">Todos os registros</option>
                  <option value="gasto">💰 Despesas</option>
                  <option value="receita">📈 Receitas</option>
                  <option value="evento">📅 Eventos</option>
                  <option value="nota">📝 Notas</option>
                </select>
              </div>
            </div>
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm px-6 py-2">
              {filteredHistory.length > 0 ? filteredHistory.map(item => <RecordItem key={item.id} item={item} showDate={true} />) : (
                <div className="py-20 text-center text-gray-400 text-sm italic">Nenhum dado registrado.</div>
              )}
            </div>
          </div>
        )}

        {view === 'reports' && (
          <div className="animate-in fade-in pb-20 text-left space-y-6">
            <h2 className="text-3xl font-black mb-4 tracking-tight">Financeiro Mensal</h2>
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm inline-block">
              <input type="month" className="text-xs font-bold border-none bg-gray-50 rounded-lg p-2 outline-none" value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-green-600 rounded-3xl p-6 shadow-xl text-white">
                <p className="text-green-100 text-[10px] font-black uppercase tracking-widest mb-1">Receitas</p>
                <h3 className="text-2xl font-black">+ R$ {monthlyReport.totalIncome.toFixed(2)}</h3>
              </div>
              <div className="bg-red-600 rounded-3xl p-6 shadow-xl text-white">
                <p className="text-red-100 text-[10px] font-black uppercase tracking-widest mb-1">Despesas</p>
                <h3 className="text-2xl font-black">- R$ {monthlyReport.totalExpenses.toFixed(2)}</h3>
              </div>
              <div className="bg-white border-2 border-gray-100 rounded-3xl p-6 shadow-sm">
                <p className="text-gray-400 text-[10px] font-black uppercase tracking-widest mb-1">Saldo Final</p>
                <h3 className={`text-2xl font-black ${monthlyReport.balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  R$ {monthlyReport.balance.toFixed(2)}
                </h3>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">Receitas do Período</h4>
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4">
                  {monthlyReport.incomeList.length > 0 ? monthlyReport.incomeList.map(item => <RecordItem key={item.id} item={item} showDate={true} />) : (
                    <p className="py-8 text-center text-gray-300 text-[10px] italic">Sem entradas.</p>
                  )}
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">Despesas do Período</h4>
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4">
                  {monthlyReport.expensesList.length > 0 ? monthlyReport.expensesList.map(item => <RecordItem key={item.id} item={item} showDate={true} />) : (
                    <p className="py-8 text-center text-gray-300 text-[10px] italic">Sem saídas.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {view === 'settings' && (
          <div className="animate-in fade-in pb-20 text-left w-full">
            <h2 className="text-3xl font-black mb-8 tracking-tight">Ajustes da IA</h2>
            <div className="space-y-6">
              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-8 space-y-10">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="flex flex-col">
                    <label className="text-[10px] font-black text-gray-400 uppercase mb-3 block tracking-widest ml-1 flex items-center gap-1">
                      <Key size={12} /> Sua Chave Groq/Gemini
                    </label>
                    <input 
                      type="password" 
                      placeholder="Cole sua chave aqui..." 
                      className="w-full text-sm bg-gray-50 border border-gray-100 rounded-2xl p-4 outline-none font-mono"
                      value={settings.apiKey}
                      onChange={(e) => setSettings({...settings, apiKey: e.target.value})}
                    />
                  </div>
                  <div className="flex flex-col">
                    <label className="text-[10px] font-black text-gray-400 uppercase mb-3 block tracking-widest ml-1">Modelo Ativo</label>
                    <div className="relative">
                      <select 
                        className="w-full text-sm bg-gray-50 border border-gray-100 rounded-2xl p-4 outline-none font-bold cursor-pointer appearance-none"
                        value={settings.model}
                        onChange={(e) => setSettings({...settings, model: e.target.value})}
                      >
                        <optgroup label="Groq (Meta / Mistral)">
                          <option value="llama-3.3-70b-versatile">Llama 3.3 70B (Melhor)</option>
                          <option value="llama-3.1-8b-instant">Llama 3.1 8B (Mais rápido)</option>
                          <option value="mixtral-8x7b-32768">Mixtral 8x7B</option>
                        </optgroup>
                        <optgroup label="Google">
                          <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
                        </optgroup>
                      </select>
                      <ChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-gray-400 pointer-events-none" size={16} />
                    </div>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
                    const btn = document.getElementById('save-btn');
                    if (btn) {
                      btn.innerText = 'Configuração Salva!';
                      btn.classList.replace('bg-blue-600', 'bg-green-600');
                      setTimeout(() => { 
                        btn.innerText = 'Gravar Alterações'; 
                        btn.classList.replace('bg-green-600', 'bg-blue-600'); 
                      }, 2000);
                    }
                  }}
                  id="save-btn"
                  className="w-full bg-blue-600 text-white font-black text-xs py-5 rounded-3xl shadow-xl uppercase tracking-widest transition-all hover:scale-[1.01] active:scale-95 flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={16} /> Gravar Alterações
                </button>
              </div>
              <div className="flex gap-4">
                <button 
                  onClick={() => { if(confirm('Limpar conversa?')) setMessages([{ id: 'init', role: 'assistant', content: 'Chat reiniciado.', timestamp: new Date().toISOString() }]); }}
                  className="flex-1 bg-white border border-gray-100 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest text-gray-400 flex items-center justify-center gap-2"
                >
                  <RefreshCw size={12} /> Limpar Conversa
                </button>
                <button 
                  onClick={() => { if(confirm('Executar correção automática de registros?')) fixMisclassifiedRecords(); }}
                  className="flex-1 bg-amber-50 border border-amber-100 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest text-amber-600 flex items-center justify-center gap-2"
                >
                  <RefreshCw size={12} /> Corrigir Registros
                </button>
                <button 
                  onClick={() => { if(confirm('Apagar todos os dados do app?')) { localStorage.clear(); window.location.reload(); } }}
                  className="flex-1 bg-red-50 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest text-red-400 flex items-center justify-center gap-2"
                >
                  <Trash2 size={12} /> Reset Total
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 w-full bg-white/90 backdrop-blur-lg border-t border-gray-100 px-8 py-3 flex justify-between items-center z-50">
        <NavItem id="chat" icon={MessageSquare} label="Bot" />
        <NavItem id="history" icon={History} label="Dados" />
        <NavItem id="reports" icon={PieChart} label="Mês" />
        <NavItem id="settings" icon={SettingsIcon} label="Mais" />
      </nav>

      {/* Modal bonito para aviso de API key */}
      {showNoApiModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { setShowNoApiModal(false); setPendingUserText(null); }} />
          <div className="relative bg-white rounded-2xl p-6 w-[92%] max-w-md mx-auto shadow-xl z-70">
            <div className="flex items-start gap-4">
              <div className="p-2 rounded-full bg-amber-100 text-amber-600">
                <AlertCircle size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold">Continuar sem a API Key?</h3>
                <p className="text-sm text-gray-600 mt-2">Nenhuma API key está configurada. Se você prosseguir sem a IA, o app usará apenas uma heurística local para extrair valores e categorias — isso pode causar erros de classificação. Deseja continuar sem a API ou abrir Ajustes para colar sua chave?</p>
                <div className="mt-4 flex gap-3">
                  <button onClick={handleNoApiCancel} className="flex-1 bg-gray-100 text-gray-700 py-2 rounded-lg font-bold">Abrir Ajustes</button>
                  <button onClick={handleNoApiConfirm} className="flex-1 bg-amber-500 text-white py-2 rounded-lg font-bold">Prosseguir sem IA</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer fixo */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 py-3 text-center text-[15px] text-gray-400 font-semibold z-40 md:pl-24">
        Desenvolvido por Victor Vale
      </footer>
    </div>
  );
};

export default App;
