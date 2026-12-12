import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles, Trash2, ShieldAlert } from "lucide-react";
import { chatWithAiApi } from "../utils/api";
import { AI_DISCLAIMER, generateLocalAiReply } from "../utils/aiEngine";
import { loadStoredCollection, saveStoredCollection } from "../utils/storage";

const SUGGESTED_QUESTIONS = [
  "Where did I spend the most money this month?",
  "How much did I spend on food?",
  "How much money did I save this month?",
  "Am I spending too much?",
  "Which expenses can I reduce?",
  "How much did I spend last week?",
  "What is my biggest expense category?",
  "How can I save ₹2,000 next month?",
  "Compare this month with last month.",
  "Give me a summary of my spending.",
];

const WELCOME_MESSAGE = {
  id: "ai-welcome",
  role: "assistant",
  content:
    "Hi Nishita! I'm **Spendly AI**. Ask me anything about your real transactions, category spending, monthly comparisons, budgets, or realistic ways to save more.",
  provider: "local-engine",
};

function renderFormattedLine(line, lineIdx) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p key={lineIdx} className="chat-line">
      {parts.map((part, idx) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        return <span key={idx}>{part}</span>;
      })}
    </p>
  );
}

export default function AiAssistantPage({
  transactions,
  budgets,
  subscriptions,
  selectedMonth,
  backendConnected,
}) {
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [providerLabel, setProviderLabel] = useState("Grounded in Real Data");
  const hasLoadedChat = useRef(false);
  const bottomRef = useRef(null);
  const nextIdRef = useRef(1);

  useEffect(() => {
    let active = true;
    loadStoredCollection("ai_chat_history", []).then((saved) => {
      if (!active) return;
      hasLoadedChat.current = true;
      if (Array.isArray(saved) && saved.length > 0) {
        setMessages(saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hasLoadedChat.current) return;
    saveStoredCollection("ai_chat_history", messages);
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const askQuestion = async (questionText) => {
    const trimmed = questionText.trim();
    if (!trimmed || isLoading) return;

    const userId = `user-${nextIdRef.current}`;
    nextIdRef.current += 1;
    const userMsg = {
      id: userId,
      role: "user",
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setIsLoading(true);

    let result = null;

    if (backendConnected) {
      try {
        const historyPayload = nextHistory
          .filter((m) => m.id !== "ai-welcome")
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content }));

        result = await chatWithAiApi({
          message: trimmed,
          month: selectedMonth,
          history: historyPayload,
        });
      } catch {
        result = null;
      }
    }

    if (!result) {
      result = generateLocalAiReply({
        question: trimmed,
        transactions,
        budgets,
        subscriptions,
        selectedMonth,
      });
    }

    setProviderLabel(
      result.provider === "gemini"
        ? "Gemini AI • Grounded in SQLite"
        : "Spendly Intelligence • Grounded in Real Data"
    );

    const botId = `bot-${nextIdRef.current}`;
    nextIdRef.current += 1;
    const botMsg = {
      id: botId,
      role: "assistant",
      content: result.reply,
      provider: result.provider,
    };

    setMessages((prev) => [...prev, botMsg]);
    setIsLoading(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    askQuestion(input);
  };

  const handleClearChat = () => {
    setMessages([WELCOME_MESSAGE]);
  };

  return (
    <div className="ai-page">
      <div className="panel page-toolbar">
        <div className="ai-header-title">
          <div className="ai-badge-icon">
            <Bot size={20} />
          </div>
          <div>
            <h3>Spendly AI Money Assistant</h3>
            <p className="muted">{providerLabel}</p>
          </div>
        </div>

        <button
          type="button"
          className="secondary-btn"
          onClick={handleClearChat}
        >
          <Trash2 size={15} />
          <span>Clear Chat</span>
        </button>
      </div>

      <section className="panel suggested-panel">
        <div className="suggested-head">
          <Sparkles size={15} />
          <span>Suggested Questions</span>
        </div>
        <div className="suggested-chips">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="question-chip"
              disabled={isLoading}
              onClick={() => askQuestion(q)}
            >
              {q}
            </button>
          ))}
        </div>
      </section>

      <section className="panel chat-shell">
        <div className="chat-messages">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`chat-row ${isUser ? "user" : "assistant"}`}
              >
                <div className={`chat-avatar ${isUser ? "user" : "assistant"}`}>
                  {isUser ? "N" : <Bot size={16} />}
                </div>
                <div className={`chat-bubble ${isUser ? "user" : "assistant"}`}>
                  {msg.content
                    .split("\n")
                    .map((line, idx) => renderFormattedLine(line, idx))}
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="chat-row assistant">
              <div className="chat-avatar assistant">
                <Bot size={16} />
              </div>
              <div className="chat-bubble assistant typing-bubble">
                <span>Analyzing your Spendly transactions...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form className="chat-input-bar" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Ask about your spending, budgets, food expenses, or saving tips..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
          />
          <button
            type="submit"
            className="primary-btn"
            disabled={isLoading || !input.trim()}
          >
            <Send size={16} />
            <span>Send</span>
          </button>
        </form>

        <div className="ai-disclaimer">
          <ShieldAlert size={14} />
          <span>{AI_DISCLAIMER}</span>
        </div>
      </section>
    </div>
  );
}
