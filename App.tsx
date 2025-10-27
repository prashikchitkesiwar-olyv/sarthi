import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { ChatMessage } from './types';
import { generateResponse, generateFullAnalysis } from './services/geminiService';
import { FileUpload } from './components/FileUpload';
import { BotIcon, SendIcon, UserIcon, LockIcon, CreditCardIcon, InquiryIcon, NewAccountIcon, InfoIcon, ChatBubbleIcon, CloseIcon, BrainCircuitIcon, TrendingUpIcon, ShieldCheckIcon, SparklesIcon, ChevronDownIcon, CalendarIcon, CheckCircleIcon, XCircleIcon, CollectionIcon, BanknotesIcon, ReceiptPercentIcon, SpeakerIcon } from './components/icons';
import * as pdfjsLib from 'pdfjs-dist';

// Configure the worker for pdf.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs`;

// --- Audio Decoding Helpers ---
function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}


// --- PDF Processing Logic ---
class PasswordRequiredError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PasswordRequiredError';
    }
}

async function extractTextFromPdf(file: File, password?: string): Promise<string> {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer, password });
    
    try {
        const pdf = await loadingTask.promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => ('str' in item ? item.str : '')).join(' ');
            fullText += pageText + '\n';
        }
        return fullText;
    } catch (error: any) {
        if (error.name === 'PasswordException') {
            throw new PasswordRequiredError('This PDF is password protected. Please provide the password.');
        } else {
            console.error('Failed to parse PDF:', error);
            throw new Error('Failed to process the PDF. It may be corrupted or in an unsupported format.');
        }
    }
}


// --- Sub-Components ---

const Message: React.FC<{ message: ChatMessage; isPlaying: boolean; onToggleAudio: (message: ChatMessage) => void; }> = React.memo(({ message, isPlaying, onToggleAudio }) => {
    const isBot = message.role === 'bot' || message.role === 'system';
    
    return (
        <div className={`flex items-start gap-4 my-4 ${isBot ? '' : 'flex-row-reverse'}`}>
            <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${isBot ? 'bg-[#87c71A]' : 'bg-gray-400'}`}>
                {isBot ? <BotIcon className="w-6 h-6 text-white" /> : <UserIcon className="w-6 h-6 text-white" />}
            </div>
            <div className={`relative group p-4 rounded-lg max-w-lg break-words shadow-md ${isBot ? 'bg-gray-200 text-gray-800 rounded-bl-none' : 'bg-[#87c71A] text-white rounded-br-none'}`}>
                <p style={{ whiteSpace: 'pre-wrap' }}>{message.content}</p>
                 {isBot && message.audio && (
                     <button 
                        onClick={() => onToggleAudio(message)}
                        className={`absolute -bottom-3 -right-3 bg-white p-1.5 rounded-full shadow-md transition-colors ${isPlaying ? 'text-red-500 hover:bg-red-50' : 'text-gray-500 hover:text-[#87c71A] hover:bg-gray-100'}`}
                        aria-label={isPlaying ? "Stop audio" : "Play audio response"}
                    >
                        <SpeakerIcon className="w-4 h-4" />
                    </button>
                )}
            </div>
        </div>
    );
});

const ChatInput: React.FC<{ onSend: (text: string) => void; isLoading: boolean }> = ({ onSend, isLoading }) => {
    const [text, setText] = useState('');
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const handleSend = () => {
        if (text.trim() && !isLoading) {
            onSend(text.trim());
            setText('');
        }
    };
    
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };
    
    useEffect(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
      }
    }, [text]);

    return (
        <div className="flex-shrink-0 p-4 bg-white/80 backdrop-blur-sm border-t border-gray-200 flex items-center gap-4">
            <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question about your report..."
                className="flex-grow bg-gray-100 text-gray-800 rounded-lg p-3 resize-none focus:outline-none focus:ring-2 focus:ring-[#87c71A] max-h-40"
                rows={1}
                disabled={isLoading}
            />
            <button
                onClick={handleSend}
                disabled={isLoading || !text.trim()}
                className="bg-[#87c71A] text-white p-3 rounded-full hover:bg-[#76b017] disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-[#87c71A] focus:ring-opacity-50"
                aria-label="Send message"
            >
                {isLoading ? (
                    <div className="w-6 h-6 border-2 border-t-transparent border-white rounded-full animate-spin"></div>
                ) : (
                    <SendIcon className="w-6 h-6" />
                )}
            </button>
        </div>
    );
};

const PasswordPrompt: React.FC<{ fileName: string; onSubmit: (password: string) => void; onCancel: () => void; isLoading: boolean; }> = ({ fileName, onSubmit, onCancel, isLoading }) => {
    const [password, setPassword] = useState('');
    const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); if (password) onSubmit(password); };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-md">
                <div className="flex items-center mb-4"><LockIcon className="w-6 h-6 text-yellow-500 mr-3" /><h2 className="text-xl font-bold text-gray-800">Password Required</h2></div>
                <p className="text-gray-600 mb-6">The file <span className="font-semibold text-gray-700 truncate">{fileName}</span> is encrypted. Please enter the password to proceed.</p>
                <form onSubmit={handleSubmit}>
                    <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-gray-100 text-gray-800 rounded-lg p-3 mb-6 focus:outline-none focus:ring-2 focus:ring-[#87c71A]" placeholder="Enter PDF Password" autoFocus />
                    <div className="flex justify-end gap-4">
                        <button type="button" onClick={onCancel} disabled={isLoading} className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold rounded-lg transition-colors duration-300 disabled:opacity-50">Cancel</button>
                        <button type="submit" disabled={isLoading || !password} className="px-6 py-2 bg-[#87c71A] hover:bg-[#76b017] text-white font-semibold rounded-lg transition-colors duration-300 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center">{isLoading ? (<><div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin mr-2"></div><span>Unlocking...</span></>) : ('Unlock')}</button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const UtilizationGauge: React.FC<{ percentage: number }> = ({ percentage }) => {
    const radius = 20; const circumference = 2 * Math.PI * radius; const offset = circumference - (percentage / 100) * circumference;
    let colorClass = 'stroke-green-500'; if (percentage > 30) colorClass = 'stroke-yellow-500'; if (percentage > 70) colorClass = 'stroke-red-500';
    return (<div className="relative w-12 h-12 flex-shrink-0"><svg className="w-full h-full" viewBox="0 0 50 50"><circle className="stroke-gray-200" strokeWidth="5" fill="transparent" r={radius} cx="25" cy="25"/><circle className={`transform -rotate-90 origin-center ${colorClass}`} strokeWidth="5" strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" fill="transparent" r={radius} cx="25" cy="25"/></svg><span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-700">{percentage}%</span></div>);
};

const SummaryReport: React.FC<{ summary: any }> = ({ summary }) => (
    <div className="w-full max-w-4xl p-4 space-y-6"><div className="grid grid-cols-1 md:grid-cols-2 gap-6"><div className="bg-white/50 backdrop-blur-sm p-6 rounded-xl border border-gray-200"><div className="flex items-center gap-4 mb-4"><CreditCardIcon className="w-8 h-8 text-[#87c71A]" /><h3 className="text-lg font-semibold text-gray-900">Credit Utilization</h3></div>{(!summary.creditUtilization || summary.creditUtilization.length === 0) ? (<p className="text-gray-500 text-sm">No credit card utilization data found.</p>) : (<div className="space-y-4">{summary.creditUtilization.map((card: any, index: number) => (<div key={index} className="flex items-center justify-between gap-4"><div className="flex-grow"><p className="font-semibold text-gray-800 text-sm">{card.cardName}</p><p className="text-xs text-gray-500">Outstanding: <span className="font-medium text-gray-700">{card.outstandingBalance}</span></p><p className="text-xs text-gray-500">Total Limit: <span className="font-medium text-gray-700">{card.totalLimit}</span></p></div><UtilizationGauge percentage={card.utilizationPercentage} /></div>))}</div>)}</div><div className="bg-white/50 backdrop-blur-sm p-6 rounded-xl border border-gray-200"><div className="flex items-center gap-4 mb-4"><InquiryIcon className="w-8 h-8 text-[#87c71A]" /><h3 className="text-lg font-semibold text-gray-900">{summary.newInquiries?.length > 0 ? 'New Inquiries' : 'Most Recent Inquiry'}</h3></div>{summary.newInquiries?.length > 0 ? (<ul className="space-y-3">{summary.newInquiries.map((item: any, index: number) => (<li key={index} className="text-sm"><strong className="font-semibold text-gray-800">{item.creditorName}</strong><p className="text-gray-500 text-xs">{item.purpose} - {item.amount}</p><p className="text-gray-500 text-xs">{item.date}</p></li>))}</ul>) : summary.lastEverInquiry ? (<div className="text-sm"><strong className="font-semibold text-gray-800">{summary.lastEverInquiry.creditorName}</strong><p className="text-gray-500 text-xs">{summary.lastEverInquiry.purpose} - {summary.lastEverInquiry.amount}</p><p className="text-gray-500 text-xs">{summary.lastEverInquiry.date}</p></div>) : (<p className="text-gray-500 text-sm">No new inquiries found.</p>)}</div><div className="bg-white/50 backdrop-blur-sm p-6 rounded-xl border border-gray-200"><div className="flex items-center gap-4 mb-4"><NewAccountIcon className="w-8 h-8 text-[#87c71A]" /><h3 className="text-lg font-semibold text-gray-900">{summary.newTradelines?.length > 0 ? 'New Accounts' : 'Most Recent Account'}</h3></div>{summary.newTradelines?.length > 0 ? (<ul className="space-y-3">{summary.newTradelines.map((item: any, index: number) => (<li key={index} className="text-sm"><strong className="font-semibold text-gray-800">{item.creditorName}</strong><p className="text-gray-500 text-xs">{item.accountType} - <span className="font-medium text-gray-700">{item.accountStatus}</span></p><p className="text-gray-500 text-xs">{item.dateOpened}</p></li>))}</ul>) : summary.lastEverTradeline ? (<div className="text-sm"><strong className="font-semibold text-gray-800">{summary.lastEverTradeline.creditorName}</strong><p className="text-gray-500 text-xs">{summary.lastEverTradeline.accountType} - <span className="font-medium text-gray-700">{summary.lastEverTradeline.accountStatus}</span></p><p className="text-gray-500 text-xs">{summary.lastEverTradeline.dateOpened}</p></div>) : (<p className="text-gray-500 text-sm">No new accounts found.</p>)}</div><div className="bg-white/50 backdrop-blur-sm p-6 rounded-xl border border-gray-200"><div className="flex items-center gap-4 mb-4"><InfoIcon className="w-8 h-8 text-[#87c71A]" /><h3 className="text-lg font-semibold text-gray-900">Key Observations</h3></div>{(!summary.otherObservations || summary.otherObservations.length === 0) ? (<p className="text-gray-500 text-sm">No other notable observations in the last 30 days.</p>) : (<ul className="space-y-3 list-disc list-inside">{summary.otherObservations.map((item: string, index: number) => (<li key={index} className="text-gray-700 text-sm">{item}</li>))}</ul>)}</div></div></div>
);

const FloatingChatWidget: React.FC<{ onClick: () => void }> = ({ onClick }) => (
    <button onClick={onClick} className="md:hidden fixed bottom-24 right-6 bg-[#87c71A] text-white w-16 h-16 rounded-full shadow-lg flex items-center justify-center z-40 hover:bg-[#76b017] transition-transform transform hover:scale-110" aria-label="Open chat"><ChatBubbleIcon className="w-8 h-8" /></button>
);

const ChatModal: React.FC<{ isOpen: boolean; onClose: () => void; messages: ChatMessage[]; onSend: (text: string) => void; isLoading: boolean; onToggleAudio: (message: ChatMessage) => void; currentlyPlayingId: string | null; }> = ({ isOpen, onClose, messages, onSend, isLoading, onToggleAudio, currentlyPlayingId }) => {
    const messagesEndRef = useRef<HTMLDivElement>(null);
    useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
    if (!isOpen) return null;
    return (<div className="fixed inset-0 bg-[#f4f4f4] z-50 flex flex-col"><header className="bg-white p-4 flex items-center justify-between shadow-md flex-shrink-0 border-b border-gray-200"><h2 className="text-lg font-bold text-gray-800">Chat with AI Assistant</h2><button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100"><CloseIcon className="w-6 h-6 text-gray-700" /></button></header><div className="flex-grow p-4 overflow-y-auto">{messages.map((msg) => (<Message key={msg.id} message={msg} isPlaying={currentlyPlayingId === msg.id} onToggleAudio={onToggleAudio} />))}<div ref={messagesEndRef} /></div><ChatInput onSend={onSend} isLoading={isLoading} /></div>);
};

const LandingPage = () => {
    const benefits = [{ icon: BrainCircuitIcon, title: "Instant AI Analysis", description: "Olyv-powered insights in seconds." },{ icon: TrendingUpIcon, title: "Track Score Changes", description: "Understand what's new and what's changed." },{ icon: ShieldCheckIcon, title: "Secure & Private", description: "Your report is processed in-browser." },{ icon: SparklesIcon, title: "Personalized Insights", description: "Ask any question about your data." }];
    return (<div className="w-full max-w-4xl mx-auto p-8 text-center"><h1 className="text-5xl font-extrabold text-gray-900">Olyv <span className="text-[#87c71A]">Plus</span></h1><p className="mt-4 text-xl text-gray-600">Know more about your credit score.</p><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mt-12 text-left">{benefits.map((item, index) => (<div key={index} className="bg-white/50 p-6 rounded-lg border border-gray-200"><item.icon className="w-8 h-8 text-[#87c71A] mb-4" /><h3 className="font-bold text-lg text-gray-800">{item.title}</h3><p className="text-gray-500 text-sm mt-1">{item.description}</p></div>))}</div><p className="mt-8 text-xs text-gray-500">AI analysis is powerful and may take up to 3 minutes to complete. Please be patient.</p></div>);
};

const PaymentHistoryGrid: React.FC<{ history: string }> = ({ history }) => {
    const payments = useMemo(() => {
        if (!history) return [];
        return history.split(',').map(p => {
            const [month, status] = p.trim().split(':');
            return { month: month?.trim(), status: status?.trim() };
        }).slice(0, 12);
    }, [history]);

    const getStatusIconAndColor = (status: string) => {
        if (!status) return { Icon: null, bgColor: 'bg-gray-200', iconColor: '' };
        const s = status.toLowerCase();
        if (s === 'std' || s === 'ok' || s === '000') {
            return { Icon: CheckCircleIcon, bgColor: 'bg-green-100', iconColor: 'text-green-600' };
        }
        if (parseInt(s, 10) > 0) {
            return { Icon: XCircleIcon, bgColor: 'bg-red-100', iconColor: 'text-red-600' };
        }
        return { Icon: null, bgColor: 'bg-gray-300', iconColor: '' }; // for 'XXX' or other statuses
    };

    return (
        <div>
            <h4 className="text-sm font-semibold text-gray-700 mb-2">12-Month Payment History</h4>
            <div className="grid grid-cols-6 gap-2">
                {payments.map((p, i) => {
                    const { Icon, bgColor, iconColor } = getStatusIconAndColor(p.status);
                    return (
                        <div key={i} className="text-center">
                            <div className={`w-full h-8 rounded ${bgColor} flex items-center justify-center`} title={`${p.month}: ${p.status}`}>
                                {Icon && <Icon className={`w-5 h-5 ${iconColor}`} />}
                            </div>
                            <p className="text-xs text-gray-500 mt-1">{p.month}</p>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

const AccountDetailModal: React.FC<{ account: any | null; onClose: () => void }> = ({ account, onClose }) => {
    if (!account) return null;

    const DetailItem: React.FC<{ label: string; value: string | null }> = ({ label, value }) => (
        <div>
            <p className="text-xs text-gray-500 font-medium">{label}</p>
            <p className="text-sm text-gray-800 font-semibold">{value || 'N/A'}</p>
        </div>
    );
    
    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4" onClick={onClose}>
            <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">{account.creditorName}</h2>
                        <p className="text-sm text-gray-600">{account.accountType}</p>
                    </div>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-200"><CloseIcon className="w-5 h-5 text-gray-600" /></button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
                    <DetailItem label="Account Number" value={account.accountNumber} />
                    <DetailItem label="Status" value={account.accountStatus} />
                    <DetailItem label="Total Loan / Limit" value={account.sanctionedAmount} />
                    <DetailItem label="Current Balance" value={account.currentBalance} />
                    <DetailItem label="Date Opened" value={account.dateOpened} />
                    <DetailItem label="Last Payment Date" value={account.lastPaymentDate} />
                    <DetailItem label="Date Reported" value={account.dateReported} />
                    {account.dateClosed && <DetailItem label="Date Closed" value={account.dateClosed} />}
                </div>

                {account.paymentHistory && <PaymentHistoryGrid history={account.paymentHistory} />}
            </div>
        </div>
    );
};

const CreditScoreDisplay: React.FC<{ score: number | null }> = ({ score }) => {
    if (score === null || score === undefined) {
        return null;
    }

    const getScoreRating = (s: number) => {
        if (s >= 750) return { text: "Excellent", color: "text-green-600" };
        if (s >= 700) return { text: "Good", color: "text-blue-500" };
        if (s >= 650) return { text: "Fair", color: "text-yellow-500" };
        return { text: "Needs Improvement", color: "text-red-500" };
    };

    const rating = getScoreRating(score);
    // Assuming a typical credit score range of 300-900 for the progress calculation
    const progress = Math.max(0, Math.min(100, ((score - 300) / (900 - 300)) * 100));

    const radius = 45;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (progress / 100) * circumference;

    return (
        <div className="bg-white rounded-xl border border-gray-200 p-6 flex flex-col items-center justify-center">
            <h2 className="text-lg font-bold text-gray-800 mb-4">Your Credit Score</h2>
            <div className="relative w-32 h-32">
                <svg className="w-full h-full" viewBox="0 0 100 100">
                    <circle className="stroke-gray-200" strokeWidth="8" fill="transparent" r={radius} cx="50" cy="50" />
                    <circle className={`stroke-[#87c71A] transform -rotate-90 origin-center transition-all duration-1000 ease-out`} strokeWidth="8" strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" fill="transparent" r={radius} cx="50" cy="50" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-4xl font-extrabold text-gray-900">{score}</span>
                    <span className={`text-sm font-bold ${rating.color}`}>{rating.text}</span>
                </div>
            </div>
        </div>
    );
};

const ReportDashboard: React.FC<{ summary: any, fullReport: any, onAccountSelect: (account: any) => void, onReset: () => void }> = ({ summary, fullReport, onAccountSelect, onReset }) => {
    const [isSummaryVisible, setIsSummaryVisible] = useState(false);

    const { loans, creditCards } = useMemo(() => {
        const all = fullReport?.allAccounts || [];
        return {
            loans: all.filter((acc: any) => acc.accountType?.toLowerCase().includes('loan')),
            creditCards: all.filter((acc: any) => acc.accountType?.toLowerCase().includes('card')),
        };
    }, [fullReport]);

    const AccountTable: React.FC<{ accounts: any[], title: string, accountCategory: 'loan' | 'card' }> = ({ accounts, title, accountCategory }) => (
        <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-bold text-gray-800 mb-4">{title}</h2>
            <div className="overflow-x-auto">
                <table className="w-full text-xs text-left text-gray-600">
                    <thead className="text-xs text-gray-700 uppercase bg-gray-100"><tr><th scope="col" className="px-2 py-3">Creditor</th><th scope="col" className="px-2 py-3">{accountCategory === 'card' ? 'Limit' : 'Loan Amount'}</th><th scope="col" className="px-2 py-3">Balance</th><th scope="col" className="px-2 py-3">Status</th></tr></thead>
                    <tbody>{accounts.map((acc: any, i: number) => (<tr key={i} className={`border-b border-gray-200 hover:bg-gray-50 cursor-pointer ${acc.accountStatus !== 'Active' ? 'bg-gray-50 text-gray-500' : ''}`} onClick={() => onAccountSelect(acc)}><td className="px-2 py-4 font-medium text-gray-900">{acc.creditorName}</td><td className="px-2 py-4">{acc.sanctionedAmount}</td><td className="px-2 py-4">{acc.currentBalance}</td><td className="px-2 py-4"><span className={`px-2 py-1 text-xs rounded-full font-semibold ${acc.accountStatus === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}`}>{acc.accountStatus}</span></td></tr>))}</tbody>
                </table>
            </div>
        </div>
    );

    const SummaryCardItem: React.FC<{ icon: React.FC<{className?: string}>, label: string, value: string | number }> = ({ icon: Icon, label, value }) => (
        <div className="flex items-center gap-4">
            <div className="bg-[#87c71A]/10 p-2 rounded-lg">
                <Icon className="w-6 h-6 text-[#87c71A]" />
            </div>
            <div>
                <p className="text-xs sm:text-sm text-gray-500">{label}</p>
                <p className="text-lg sm:text-xl font-bold text-gray-900">{value}</p>
            </div>
        </div>
    );

    return (
        <div className="w-full max-w-5xl mx-auto p-2 sm:p-4 md:p-6 space-y-6">
            <div className="flex justify-end">
                <button onClick={onReset} className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold py-2 px-4 rounded-lg transition-colors duration-300">Start Over</button>
            </div>
            <CreditScoreDisplay score={fullReport?.overallSummary?.creditScore} />
            <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
                <SummaryCardItem icon={CollectionIcon} label="Active Accounts" value={fullReport?.overallSummary?.totalActiveAccounts || 0} />
                <SummaryCardItem icon={BanknotesIcon} label="Total Sanctioned" value={fullReport?.overallSummary?.totalSanctionedAmount || '₹0'} />
                <SummaryCardItem icon={ReceiptPercentIcon} label="Total Outstanding" value={fullReport?.overallSummary?.totalCurrentBalance || '₹0'} />
            </div>
            <div className="bg-white rounded-xl border border-gray-200"><button onClick={() => setIsSummaryVisible(!isSummaryVisible)} className="w-full p-4 sm:p-6 flex justify-between items-center text-left"><h2 className="text-lg sm:text-xl font-bold text-gray-800">What's Changed in 30 Days?</h2><ChevronDownIcon className={`w-6 h-6 text-gray-500 transition-transform duration-300 ${isSummaryVisible ? 'rotate-180' : ''}`} /></button>{isSummaryVisible && (<div className="pb-4"><SummaryReport summary={summary} /></div>)}</div>
            <AccountTable accounts={creditCards} title="All Credit Cards" accountCategory="card" />
            <AccountTable accounts={loans} title="All Loans" accountCategory="loan" />
            <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6"><h2 className="text-lg sm:text-xl font-bold text-gray-800 mb-4">All Inquiries</h2><div className="overflow-x-auto"><table className="w-full text-xs sm:text-sm text-left text-gray-600"><thead className="text-xs text-gray-700 uppercase bg-gray-100"><tr><th scope="col" className="px-3 py-3">Creditor</th><th scope="col" className="px-3 py-3">Date</th><th scope="col" className="px-3 py-3">Purpose</th></tr></thead><tbody>{fullReport.allInquiries?.map((inq: any, i: number) => (<tr key={i} className="border-b border-gray-200 hover:bg-gray-50"><td className="px-3 py-4 font-medium text-gray-900">{inq.creditorName}</td><td className="px-3 py-4">{inq.date}</td><td className="px-3 py-4">{inq.purpose}</td></tr>))}</tbody></table></div></div>
        </div>
    );
}

const Confetti: React.FC = () => {
    const confetti = Array.from({ length: 100 }).map((_, i) => {
        const style = {
            left: `${Math.random() * 100}%`,
            animationDuration: `${Math.random() * 2 + 3}s`,
            animationDelay: `${Math.random() * 2}s`,
            backgroundColor: ['#87c71A', '#4ade80', '#facc15', '#fb923c'][Math.floor(Math.random() * 4)],
        };
        return <div key={i} className="confetti-piece" style={style}></div>;
    });
    return <div className="confetti-container">{confetti}</div>;
};

// --- Main App Component ---

export default function App() {
    const [reportContent, setReportContent] = useState<string | null>(null);
    const [summaryData, setSummaryData] = useState<any | null>(null);
    const [fullReportData, setFullReportData] = useState<any | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState('Processing...');
    const [error, setError] = useState<string | null>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isPasswordPromptVisible, setIsPasswordPromptVisible] = useState(false);
    const [isChatModalOpen, setIsChatModalOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<any | null>(null);
    const [elapsedTime, setElapsedTime] = useState(0);
    const [showConfetti, setShowConfetti] = useState(false);
    const [analysisProgress, setAnalysisProgress] = useState(0);
    const timerRef = useRef<number | null>(null);
    
    // Audio state management
    const audioContextRef = useRef<AudioContext | null>(null);
    const activeAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
    const [currentlyPlayingId, setCurrentlyPlayingId] = useState<string | null>(null);

    useEffect(() => {
        if (!audioContextRef.current) {
            try {
                const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
                audioContextRef.current = new AudioContext({ sampleRate: 24000 });
            } catch (e) {
                console.error("Web Audio API is not supported in this browser.", e);
                setError("Your browser does not support audio playback.");
            }
        }
    }, []);

    const stopAudio = useCallback(() => {
        if (activeAudioSourceRef.current) {
            activeAudioSourceRef.current.stop();
            activeAudioSourceRef.current.disconnect();
            activeAudioSourceRef.current = null;
        }
        setCurrentlyPlayingId(null);
    }, []);

    const playAudio = useCallback(async (message: ChatMessage) => {
        if (!audioContextRef.current || !message.audio) return;
        
        stopAudio();

        try {
            if (audioContextRef.current.state === 'suspended') {
                await audioContextRef.current.resume();
            }

            const decodedBytes = decode(message.audio);
            const audioBuffer = await decodeAudioData(decodedBytes, audioContextRef.current, 24000, 1);
            
            const source = audioContextRef.current.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(audioContextRef.current.destination);
            
            source.onended = () => {
                if (activeAudioSourceRef.current === source) {
                    setCurrentlyPlayingId(null);
                    activeAudioSourceRef.current = null;
                }
            };

            source.start();
            activeAudioSourceRef.current = source;
            setCurrentlyPlayingId(message.id);
        } catch (e) {
            console.error("Failed to play audio:", e);
            setError("Sorry, there was an issue playing the audio response.");
            setCurrentlyPlayingId(null);
        }
    }, [stopAudio]);
    
    const handleToggleAudio = useCallback((message: ChatMessage) => {
        if (currentlyPlayingId === message.id) {
            stopAudio();
        } else {
            playAudio(message);
        }
    }, [currentlyPlayingId, playAudio, stopAudio]);

    useEffect(() => {
        if (isLoading) {
            timerRef.current = setInterval(() => {
                setElapsedTime(prev => prev + 1);
            }, 1000) as any;
        } else {
            if (timerRef.current) clearInterval(timerRef.current);
            setElapsedTime(0);
        }
        return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }, [isLoading]);

    const handleAnalysisComplete = useCallback((content: string, name: string, summary: any, fullReport: any) => {
        setReportContent(content); setFileName(name); setSummaryData(summary); setFullReportData(fullReport);
        setMessages([{ id: 'system-intro', role: 'system', content: `Analysis complete for ${name}. Ask me anything about your report. You can ask in English or Hindi.` }]);
        setIsLoading(false); setSelectedFile(null); setIsPasswordPromptVisible(false);
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 5000);
    }, []);

    const processFile = async (file: File, password?: string) => {
        setIsLoading(true);
        setError(null);
        setAnalysisProgress(0);

        const analysisSteps = [
            { message: "Initializing analysis...", progress: 10 },
            { message: "Extracting text from PDF...", progress: 25 },
            { message: "Sending to AI for full analysis...", progress: 60 },
            { message: "Compiling your report dashboard...", progress: 95 },
        ];

        try {
            let textContent = '';
            
            setLoadingMessage(analysisSteps[0].message);
            setAnalysisProgress(analysisSteps[0].progress);
            
            setLoadingMessage(analysisSteps[1].message);
            setAnalysisProgress(analysisSteps[1].progress);
            textContent = await extractTextFromPdf(file, password);

            setLoadingMessage(analysisSteps[2].message);
            setAnalysisProgress(analysisSteps[2].progress);
            const analysisResult = await generateFullAnalysis(textContent);
            
            setLoadingMessage(analysisSteps[3].message);
            setAnalysisProgress(analysisSteps[3].progress);
            
            const summary = analysisResult.recentActivitySummary;
            const fullReport = {
                overallSummary: analysisResult.overallSummary,
                allAccounts: analysisResult.allAccounts,
                allInquiries: analysisResult.allInquiries,
            };

            setAnalysisProgress(100);
            setLoadingMessage('Analysis Complete!');
            await new Promise(resolve => setTimeout(resolve, 500)); 

            handleAnalysisComplete(textContent, file.name, summary, fullReport);

        } catch (err) {
            if (err instanceof PasswordRequiredError) {
                setError(err.message);
                setIsPasswordPromptVisible(true);
            } else if (err instanceof Error) {
                setError(err.message);
            } else {
                setError('An unknown error occurred while processing the file.');
            }
            setIsLoading(false);
            setAnalysisProgress(0);
        }
    };


    const handleFileSelect = useCallback((file: File) => { setSelectedFile(file); processFile(file); }, []);
    const handlePasswordSubmit = (password: string) => { if (selectedFile) processFile(selectedFile, password); };
    const handleCancelPassword = () => { setIsPasswordPromptVisible(false); setSelectedFile(null); setError(null); setIsLoading(false); };

    const handleSendMessage = useCallback(async (text: string) => {
        if (!reportContent) return;
        const newUserMessage: ChatMessage = { id: `user-${Date.now()}`, role: 'user', content: text };
        setMessages((prev) => [...prev, newUserMessage]);
        setIsLoading(true); setError(null);
        try {
            const botResponse = await generateResponse(reportContent, text);
            const newBotMessage: ChatMessage = { 
                id: `bot-${Date.now()}`, 
                role: 'bot', 
                content: botResponse.text,
                audio: botResponse.audio || undefined
            };
            setMessages((prev) => [...prev, newBotMessage]);
            if (botResponse.audio) {
                playAudio(newBotMessage);
            }
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
            const errorBotMessage: ChatMessage = { id: `bot-error-${Date.now()}`, role: 'bot', content: `Sorry, I couldn't process your request. Please try again. \nError: ${errorMessage}` };
            setMessages((prev) => [...prev, errorBotMessage]);
        } finally { setIsLoading(false); }
    }, [reportContent, playAudio]);

    const handleReset = () => { stopAudio(); setReportContent(null); setSummaryData(null); setFullReportData(null); setFileName(''); setMessages([]); setError(null); setSelectedFile(null); setIsPasswordPromptVisible(false); setIsLoading(false); setAnalysisProgress(0); };

    return (
        <>
            {showConfetti && <Confetti />}
            <style>{`
                .confetti-container { position: fixed; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 9999; overflow: hidden; }
                .confetti-piece { position: absolute; width: 8px; height: 16px; opacity: 0; animation: drop 5s linear forwards; }
                @keyframes drop { 
                    0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; }
                    100% { transform: translateY(110vh) rotate(720deg); opacity: 0; }
                }
            `}</style>
            <div className="bg-[#f4f4f4] text-gray-800 min-h-screen flex flex-col">
                 <header className="bg-[#87c71A] text-white p-4 flex items-center justify-center shadow-md flex-shrink-0 z-10 sticky top-0">
                    <h1 className="text-xl font-bold">Credit Score Sarthi</h1>
                </header>
                
                <main className="flex-grow flex flex-col items-center justify-center p-2 sm:p-4 pb-28">
                    {error && !isPasswordPromptVisible && (<div className="w-full max-w-3xl mb-4 bg-red-100 border border-red-300 text-red-800 px-4 py-3 rounded-md text-center" role="alert"><p>{error}</p></div>)}
                    {isPasswordPromptVisible && selectedFile && (<PasswordPrompt fileName={selectedFile.name} onSubmit={handlePasswordSubmit} onCancel={handleCancelPassword} isLoading={isLoading} />)}
                    <AccountDetailModal account={selectedAccount} onClose={() => setSelectedAccount(null)} />

                    {!reportContent ? (
                        <>
                            <LandingPage />
                            <FileUpload 
                                onFileSelect={handleFileSelect} 
                                isLoading={isLoading} 
                                loadingMessage={loadingMessage} 
                                progress={analysisProgress}
                                elapsedTime={elapsedTime}
                                clearGlobalError={() => setError(null)} 
                            />
                        </>
                    ) : (
                        <div className="w-full h-full flex flex-col items-center">
                            {summaryData && fullReportData && <ReportDashboard summary={summaryData} fullReport={fullReportData} onAccountSelect={setSelectedAccount} onReset={handleReset} />}
                            <FloatingChatWidget onClick={() => setIsChatModalOpen(true)} />
                            <ChatModal 
                                isOpen={isChatModalOpen} 
                                onClose={() => setIsChatModalOpen(false)} 
                                messages={messages} 
                                onSend={handleSendMessage} 
                                isLoading={isLoading} 
                                onToggleAudio={handleToggleAudio}
                                currentlyPlayingId={currentlyPlayingId}
                            />
                        </div>
                    )}
                </main>
            </div>
        </>
    );
}
