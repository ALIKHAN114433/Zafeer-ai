import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Send, 
  Image as ImageIcon, 
  Plus, 
  X, 
  Loader2, 
  User,
  PanelLeft,
  Trash2,
  Mic,
  Check,
  Copy,
  ArrowUp,
  SquarePen,
  Zap,
  Sparkles
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vs } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { cn } from './lib/utils';
import { sendMessageStream, generateImage, type Message as GeminiMessage } from './services/gemini';

interface ChatMessage extends GeminiMessage {
  id: string;
  isGenerating?: boolean;
}

const ZafeerLogo = ({ className }: { className?: string }) => (
  <div className={cn("flex-shrink-0 flex items-center justify-center rounded-full bg-black text-white", className)}>
    <svg width="60%" height="60%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6h16l-10 12h10" />
    </svg>
  </div>
);

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [activeModel, setActiveModel] = useState<'gemini-3-flash-preview' | 'gemini-2.5-pro'>('gemini-3-flash-preview');
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'speechRecognition' in window)) {
      const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).speechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput(prev => prev + (prev.length > 0 ? ' ' : '') + transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch (e) {}
      setIsListening(false);
    } else {
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch (err: any) {
        if (err.name === 'InvalidStateError' || err.message?.includes('already started')) {
          // Sync state if already started
          setIsListening(true);
        } else {
          console.error('Failed to start recognition:', err);
          setIsListening(false);
        }
      }
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setAttachments(prev => [...prev, ev.target?.result as string]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() && attachments.length === 0) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      attachments: [...attachments]
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setAttachments([]);

    if (input.toLowerCase().startsWith('/image ')) {
      setIsGeneratingImage(true);
      const prompt = input.slice(7);
      const assistantId = (Date.now() + 1).toString();
      
      setMessages(prev => [...prev, {
        id: assistantId,
        role: 'model',
        content: `Generating image for: "${prompt}"...`,
        isGenerating: true
      }]);

      try {
        const imageUrl = await generateImage(prompt);
        if (imageUrl) {
          setMessages(prev => prev.map(m => m.id === assistantId ? {
            ...m,
            content: `![Generated Image](${imageUrl})\n\nGenerated based on: "${prompt}"`,
            isGenerating: false
          } : m));
        } else {
          setMessages(prev => prev.map(m => m.id === assistantId ? {
            ...m,
            content: "Sorry, I couldn't generate that image.",
            isGenerating: false
          } : m));
        }
      } catch (error) {
        setMessages(prev => prev.map(m => m.id === assistantId ? {
          ...m,
          content: "An error occurred during image generation.",
          isGenerating: false
        } : m));
      } finally {
        setIsGeneratingImage(false);
      }
      return;
    }

    const assistantId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: assistantId, role: 'model', content: '', isGenerating: true }]);

    try {
      let fullContent = '';
      const stream = sendMessageStream([...messages, userMessage], {
        model: activeModel,
        systemInstruction: "You are Zafeer AI, a highly capable artificial intelligence. You provide precise, elegant, and insightful responses."
      });
      
      for await (const chunk of stream) {
        fullContent += chunk;
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: fullContent } : m));
      }
      
      setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, isGenerating: false } : m));
    } catch (error) {
      console.error(error);
      setMessages(prev => prev.map(m => m.id === assistantId ? { 
        ...m, 
        content: "I encountered an error. Please check your API key or connection.",
        isGenerating: false 
      } : m));
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="flex h-screen w-full bg-white text-slate-800 overflow-hidden text-sm md:text-base">
      
      {/* Sidebar */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 260, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            className="flex-shrink-0 bg-[#f9f9f9] z-20 flex flex-col hidden md:flex border-r border-slate-200"
          >
            <div className="p-3">
              <button 
                onClick={() => setMessages([])}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-slate-200 transition-colors text-sm font-medium"
              >
                <div className="flex items-center gap-3 text-slate-800">
                  <ZafeerLogo className="w-7 h-7" />
                  <span>New chat</span>
                </div>
                <SquarePen className="w-5 h-5 text-slate-600" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-2 scroll-smooth">
              {/* History would go here */}
            </div>

            <div className="p-3 border-t border-slate-200">
              <button className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-slate-200 transition-colors">
                <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-sm font-medium text-slate-800">
                  Z
                </div>
                <div className="flex flex-col items-start">
                  <span className="text-sm font-medium text-slate-800">User</span>
                  <span className="text-xs text-slate-500">Free Plan</span>
                </div>
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative h-full w-full">
        {/* Header */}
        <header className="absolute top-0 left-0 right-0 h-14 flex items-center justify-between px-4 z-30 bg-white/80 backdrop-blur-md border-b border-transparent">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <PanelLeft className="w-6 h-6 text-slate-500 hover:text-slate-800" />
            </button>
            <div className="relative group">
              <button className="text-lg font-medium text-slate-800 px-3 py-1.5 flex items-center gap-2 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                Zafeer AI <span className="text-slate-500 text-sm font-normal bg-slate-100 px-2 py-0.5 rounded-md">{activeModel === 'gemini-3-flash-preview' ? '⚡ Fast' : '🧠 Pro'}</span>
              </button>
              <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-slate-200 rounded-xl shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 p-1.5">
                <button 
                  onClick={() => setActiveModel('gemini-3-flash-preview')}
                  className={cn(
                    "w-full flex flex-col items-start px-3 py-2.5 rounded-lg transition-colors text-left",
                    activeModel === 'gemini-3-flash-preview' ? "bg-slate-100" : "hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <Zap className="w-4 h-4 text-emerald-500" />
                    Zafeer Fast
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">Great for quick, everyday tasks</div>
                </button>
                <button 
                  onClick={() => setActiveModel('gemini-2.5-pro')}
                  className={cn(
                    "w-full flex flex-col items-start px-3 py-2.5 rounded-lg transition-colors text-left mt-1",
                    activeModel === 'gemini-2.5-pro' ? "bg-slate-100" : "hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <Sparkles className="w-4 h-4 text-purple-500" />
                    Zafeer Advanced
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">Best for complex reasoning</div>
                </button>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button 
                onClick={() => setMessages([])}
                className="p-2 rounded-lg hover:bg-slate-100 transition-colors text-slate-500 hover:text-red-500"
                title="Clear Chat"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col overflow-hidden pt-14">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6">
              <div className="w-full max-w-2xl flex flex-col items-center justify-center space-y-6">
                 <ZafeerLogo className="w-16 h-16" />
                 <h2 className="text-3xl font-semibold text-black tracking-tight">
                    How can I help you today?
                 </h2>
              </div>
            </div>
          ) : (
            <div 
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-4 md:px-0 scroll-smooth pb-8"
            >
              <div className="max-w-3xl mx-auto w-full flex flex-col gap-6 pt-6 px-4 md:px-6">
                 {messages.map((m) => (
                    <div
                       key={m.id}
                       className={cn(
                          "flex w-full",
                          m.role === 'user' ? "justify-end" : "justify-start"
                       )}
                    >
                       {m.role === 'user' ? (
                          <div className="max-w-[70%] flex flex-col items-end gap-2 text-base">
                             {m.attachments && m.attachments.length > 0 && (
                                <div className="flex flex-wrap justify-end gap-2">
                                   {m.attachments.map((att, i) => (
                                      <img 
                                         key={i} 
                                         src={att} 
                                         alt="Attachment" 
                                         className="max-h-64 object-contain rounded-2xl bg-slate-100"
                                         referrerPolicy="no-referrer"
                                      />
                                   ))}
                                </div>
                             )}
                             <div className="px-5 py-3 rounded-[24px] rounded-br-[8px] bg-slate-100 text-slate-800">
                                {m.content}
                             </div>
                          </div>
                       ) : (
                          <div className="flex w-full text-base">
                             <div className="flex-1 overflow-hidden min-w-0">
                                {m.isGenerating && !m.content ? (
                                   <div className="flex gap-1.5 items-center py-2 h-6">
                                      <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.5 }} className="w-2 h-2 rounded-full bg-slate-400" />
                                   </div>
                                ) : (
                                   <div className="markdown-body">
                                      <ReactMarkdown
                                         components={{
                                            code({ node: _node, className, children, ...props }) {
                                               const match = /language-(\w+)/.exec(className || '');
                                               const content = String(children).replace(/\n$/, '');
                                               
                                               if (match) {
                                                  return (
                                                     <div className="relative group/code my-4 rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                                                        <div className="flex items-center justify-between px-4 py-2 bg-slate-100 text-xs border-b border-slate-200">
                                                           <span className="font-mono text-slate-500">{match[1]}</span>
                                                           <button 
                                                              onClick={() => copyToClipboard(content, `${m.id}-${match[1]}`)}
                                                              className="flex items-center gap-1.5 text-slate-500 hover:text-slate-800 transition-colors"
                                                           >
                                                              {copiedId === `${m.id}-${match[1]}` ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                                                              <span>{copiedId === `${m.id}-${match[1]}` ? 'Copied!' : 'Copy code'}</span>
                                                           </button>
                                                        </div>
                                                        <SyntaxHighlighter
                                                           style={vs as any}
                                                           language={match[1]}
                                                           PreTag="div"
                                                           customStyle={{ margin: 0, background: 'transparent', padding: '1rem', fontSize: '14px' }}
                                                        >
                                                           {content}
                                                        </SyntaxHighlighter>
                                                     </div>
                                                  );
                                               }
                                               return (
                                                  <code className={className} {...props}>
                                                     {children}
                                                  </code>
                                               );
                                            }
                                         }}
                                      >
                                         {m.content}
                                      </ReactMarkdown>
                                   </div>
                                )}
                             </div>
                          </div>
                       )}
                    </div>
                 ))}
                 {/* Empty div for bottom padding */}
                 <div className="h-4" />
              </div>
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="w-full px-4 md:px-6 pb-6 pt-2 bg-gradient-to-t from-white via-white to-transparent">
          <div className="max-w-3xl mx-auto flex flex-col relative">
            
            <div className="bg-slate-50 rounded-3xl p-2 md:p-3 flex flex-col border border-slate-200 focus-within:border-slate-300 transition-colors shadow-sm focus-within:shadow-md">
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-3 px-3 pt-2 pb-1">
                  {attachments.map((att, i) => (
                    <div key={i} className="relative group/att">
                      <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-white">
                         <img 
                            src={att} 
                            className="w-full h-full object-cover" 
                            referrerPolicy="no-referrer"
                         />
                      </div>
                      <button 
                        onClick={() => removeAttachment(i)}
                        className="absolute -top-2 -right-2 bg-slate-800 text-white rounded-full p-1 opacity-0 group-hover/att:opacity-100 transition-opacity border border-white max-h-6 max-w-6 flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              
              <div className="flex items-end gap-2">
                <label className="p-2 mb-1 rounded-full hover:bg-slate-200 text-slate-500 cursor-pointer transition-colors" title="Attach file">
                  <ImageIcon className="w-6 h-6" />
                  <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileUpload} />
                </label>
                
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Message Zafeer AI..."
                  className="flex-1 bg-transparent border-none outline-none text-slate-800 py-3 min-h-[44px] max-h-52 resize-none text-[15px] md:text-base placeholder:text-slate-400"
                  rows={1}
                />
                
                {isListening ? (
                  <button
                    onClick={toggleListening}
                    className="p-2.5 mb-1 rounded-full bg-slate-200 text-slate-800 hover:bg-slate-300 transition-colors relative"
                    title="Stop listening"
                  >
                    <Mic className="w-5 h-5" />
                    <span className="absolute top-0 right-0 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={toggleListening}
                    className="p-2.5 mb-1 rounded-full hover:bg-slate-200 text-slate-500 transition-colors"
                    title="Voice input"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}

                <button
                  onClick={() => handleSubmit()}
                  disabled={(!input.trim() && attachments.length === 0) || isGeneratingImage}
                  className={cn(
                    "p-2.5 mb-1 rounded-full transition-colors flex items-center justify-center flex-shrink-0",
                    (input.trim() || attachments.length > 0) && !isGeneratingImage
                      ? "bg-black text-white hover:bg-slate-800"
                      : "bg-slate-200 text-slate-400 cursor-not-allowed"
                  )}
                >
                  {isGeneratingImage ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowUp className="w-5 h-5" />}
                </button>
              </div>
            </div>
            
            <div className="mt-3 text-center text-xs text-slate-500 font-normal">
              Zafeer AI can make mistakes. Check important info.
            </div>
          </div>
        </div>
      </main>

      <style>{`
        ::-webkit-scrollbar {
          width: 8px;
        }
        ::-webkit-scrollbar-track {
          background: transparent;
        }
        ::-webkit-scrollbar-thumb {
          background: rgba(0, 0, 0, 0.1);
          border-radius: 4px;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: rgba(0, 0, 0, 0.2);
        }
      `}</style>
    </div>
  );
}
