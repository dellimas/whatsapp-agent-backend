// =====================================================
// BACKEND - AGENTE WHATSAPP IA
// Salve este arquivo como: server.js
// =====================================================

const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const Anthropic = require('@anthropic-ai/sdk');

const app = express();
const PORT = process.env.PORT || 3000;

// =====================================================
// CONFIGURAÇÕES
// =====================================================

// Supabase
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// Anthropic Claude
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// =====================================================
// MIDDLEWARES
// =====================================================

app.use(cors());
app.use(express.json());

// =====================================================
// CONFIGURAÇÃO DO BOT
// =====================================================

const BOT_CONFIG = {
  companyName: "TechStore",
  products: [
    { id: 1, name: "Notebook Dell", price: 3500, category: "informatica" },
    { id: 2, name: "Mouse Logitech", price: 150, category: "acessorios" },
    { id: 3, name: "Teclado Mecânico", price: 450, category: "acessorios" },
    { id: 4, name: "Monitor LG 24\"", price: 800, category: "informatica" },
  ],
  systemPrompt: `Você é um assistente de vendas virtual da TechStore.

Seu objetivo é:
1. Cumprimentar o cliente de forma amigável
2. Identificar o que ele procura
3. Recomendar produtos adequados
4. Tirar dúvidas sobre produtos
5. Ajudar a finalizar a compra

PRODUTOS DISPONÍVEIS:
- Notebook Dell - R$ 3.500
- Mouse Logitech - R$ 150
- Teclado Mecânico - R$ 450
- Monitor LG 24" - R$ 800

REGRAS:
- Seja cordial e prestativo
- Faça perguntas para entender a necessidade
- Não invente informações sobre produtos
- Se não souber algo, seja honesto
- Ao finalizar venda, pergunte nome e endereço

FORMATO DE RESPOSTA:
- Mensagens curtas e diretas
- Use emojis moderadamente
- Não use formatação markdown`
};

// =====================================================
// FUNÇÕES AUXILIARES
// =====================================================

// Buscar ou criar conversa
async function getOrCreateConversation(phoneNumber) {
  // Buscar conversa existente
  const { data: existing } = await supabase
    .from('conversations')
    .select('*')
    .eq('phone_number', phoneNumber)
    .single();

  if (existing) {
    return existing;
  }

  // Criar nova conversa
  const { data: newConv } = await supabase
    .from('conversations')
    .insert({
      phone_number: phoneNumber,
      status: 'active'
    })
    .select()
    .single();

  return newConv;
}

// Salvar mensagem
async function saveMessage(conversationId, sender, content) {
  await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender,
      content
    });
}

// Buscar histórico
async function getConversationHistory(conversationId, limit = 10) {
  const { data } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('timestamp', { ascending: false })
    .limit(limit);

  return data ? data.reverse() : [];
}

// Gerar resposta com Claude
async function generateClaudeResponse(conversationHistory, userMessage) {
  try {
    // Montar contexto da conversa
    const messages = conversationHistory.map(msg => ({
      role: msg.sender === 'user' ? 'user' : 'assistant',
      content: msg.content
    }));

    // Adicionar mensagem atual
    messages.push({
      role: 'user',
      content: userMessage
    });

    // Chamar Claude API
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      system: BOT_CONFIG.systemPrompt,
      messages: messages
    });

    return response.content[0].text;
  } catch (error) {
    console.error('Erro ao gerar resposta do Claude:', error);
    return 'Desculpe, tive um problema ao processar sua mensagem. Pode tentar novamente?';
  }
}

// Enviar mensagem via Evolution API
async function sendWhatsAppMessage(phoneNumber, message) {
  try {
    const response = await fetch(`${process.env.EVOLUTION_API_URL}/message/sendText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': process.env.EVOLUTION_API_KEY
      },
      body: JSON.stringify({
        number: phoneNumber,
        text: message
      })
    });

    return await response.json();
  } catch (error) {
    console.error('Erro ao enviar mensagem WhatsApp:', error);
    return null;
  }
}

// =====================================================
// ROTAS
// =====================================================

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    service: 'whatsapp-agent-backend'
  });
});

// Webhook - Receber mensagens do WhatsApp
app.post('/webhook/whatsapp', async (req, res) => {
  try {
    console.log('Webhook recebido:', JSON.stringify(req.body, null, 2));

    const { data } = req.body;
    
    // Verificar se é mensagem de texto do usuário
    if (!data || !data.key || data.key.fromMe) {
      return res.json({ received: true });
    }

    const phoneNumber = data.key.remoteJid.replace('@s.whatsapp.net', '');
    const messageContent = data.message?.conversation || 
                          data.message?.extendedTextMessage?.text || '';

    if (!messageContent) {
      return res.json({ received: true });
    }

    // Buscar ou criar conversa
    const conversation = await getOrCreateConversation(phoneNumber);

    // Salvar mensagem do usuário
    await saveMessage(conversation.id, 'user', messageContent);

    // Buscar histórico
    const history = await getConversationHistory(conversation.id);

    // Gerar resposta com Claude
    const botResponse = await generateClaudeResponse(history, messageContent);

    // Salvar resposta do bot
    await saveMessage(conversation.id, 'bot', botResponse);

    // Enviar resposta via WhatsApp
    await sendWhatsAppMessage(phoneNumber, botResponse);

    // Atualizar timestamp da conversa
    await supabase
      .from('conversations')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', conversation.id);

    res.json({ success: true, message: 'Mensagem processada' });

  } catch (error) {
    console.error('Erro no webhook:', error);
    res.status(500).json({ error: 'Erro ao processar mensagem' });
  }
});

// API - Listar conversas
app.get('/api/conversations', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .order('last_message_at', { ascending: false });

    if (error) throw error;

    res.json(data);
  } catch (error) {
    console.error('Erro ao buscar conversas:', error);
    res.status(500).json({ error: 'Erro ao buscar conversas' });
  }
});

// API - Buscar mensagens de uma conversa
app.get('/api/conversations/:id/messages', async (req, res) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('timestamp', { ascending: true });

    if (error) throw error;

    res.json(data);
  } catch (error) {
    console.error('Erro ao buscar mensagens:', error);
    res.status(500).json({ error: 'Erro ao buscar mensagens' });
  }
});

// API - Enviar mensagem manual
app.post('/api/conversations/:id/send', async (req, res) => {
  try {
    const { id } = req.params;
    const { message } = req.body;

    // Buscar conversa
    const { data: conversation } = await supabase
      .from('conversations')
      .select('*')
      .eq('id', id)
      .single();

    if (!conversation) {
      return res.status(404).json({ error: 'Conversa não encontrada' });
    }

    // Salvar mensagem
    await saveMessage(id, 'bot', message);

    // Enviar via WhatsApp
    await sendWhatsAppMessage(conversation.phone_number, message);

    res.json({ success: true });

  } catch (error) {
    console.error('Erro ao enviar mensagem:', error);
    res.status(500).json({ error: 'Erro ao enviar mensagem' });
  }
});

// =====================================================
// INICIAR SERVIDOR
// =====================================================

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
});
