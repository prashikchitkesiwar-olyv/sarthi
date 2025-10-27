import { GoogleGenAI, Type, Modality } from "@google/genai";

if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const dateFormatDescription = "Date in DD-Mon-YYYY format (e.g., 01-Aug-2025).";

const singleTradelineSchema = {
    type: Type.OBJECT,
    properties: {
      accountType: { type: Type.STRING, description: 'Type of the account (e.g., Credit Card, Personal Loan).'},
      creditorName: { type: Type.STRING, description: 'Name of the institution.' },
      dateOpened: { type: Type.STRING, description: `Date the account was opened. ${dateFormatDescription}` },
      accountStatus: { type: Type.STRING, description: 'The current status, e.g., "Active", "Opened", "Closed".'},
    },
    required: ['accountType', 'creditorName', 'dateOpened', 'accountStatus'],
};

const singleInquirySchema = {
    type: Type.OBJECT,
    properties: {
      creditorName: { type: Type.STRING, description: 'Name of the institution that made the inquiry.' },
      date: { type: Type.STRING, description: `Date of the inquiry. ${dateFormatDescription}` },
      amount: { type: Type.STRING, description: 'The loan amount requested in the inquiry, formatted as a currency string.'},
      purpose: { type: Type.STRING, description: 'The purpose of the inquiry, if available (e.g., "Personal Loan").' }
    },
    required: ['creditorName', 'date', 'amount', 'purpose'],
};

const fullAnalysisSchema = {
    type: Type.OBJECT,
    properties: {
        recentActivitySummary: {
            type: Type.OBJECT,
            description: "A summary of significant activities within the last 30 days.",
            properties: {
                newInquiries: {
                    type: Type.ARRAY,
                    description: 'List of new credit inquiries made in the last 30 days.',
                    items: singleInquirySchema,
                },
                lastEverInquiry: {
                    ...singleInquirySchema,
                    description: 'The single most recent credit inquiry ever made. ONLY populate this if newInquiries is empty.',
                },
                newTradelines: {
                    type: Type.ARRAY,
                    description: 'List of new accounts or tradelines opened in the last 30 days.',
                    items: singleTradelineSchema,
                },
                lastEverTradeline: {
                    ...singleTradelineSchema,
                    description: 'The single most recent account ever opened. ONLY populate this if newTradelines is empty.',
                },
                creditUtilization: {
                    type: Type.ARRAY,
                    description: 'List of active credit cards and their current utilization percentages.',
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            cardName: { type: Type.STRING, description: 'The name of the credit card or issuing bank.' },
                            utilizationPercentage: { type: Type.NUMBER, description: 'The credit utilization as a whole number percentage (e.g., 35 for 35%).' },
                            outstandingBalance: { type: Type.STRING, description: 'The current outstanding balance on the card, formatted as a currency string.'},
                            totalLimit: { type: Type.STRING, description: 'The total credit limit of the card, formatted as a currency string.'},
                        },
                        required: ['cardName', 'utilizationPercentage', 'outstandingBalance', 'totalLimit'],
                    }
                },
                otherObservations: {
                    type: Type.ARRAY,
                    description: 'Any other notable changes or observations from the last 30 days. MUST include at least one positive, encouraging observation about good financial behavior.',
                    items: { type: Type.STRING }
                }
            }
        },
        overallSummary: {
            type: Type.OBJECT,
            description: "A summary of key totals from the report.",
            properties: {
                creditScore: { type: Type.NUMBER, description: "The primary credit score found in the report (e.g., 750). If not found, return null." },
                totalActiveAccounts: { type: Type.NUMBER, description: "The total count of all accounts with 'Active' status." },
                totalSanctionedAmount: { type: Type.STRING, description: "The sum of all sanctioned amounts/credit limits for active accounts, formatted as a currency string." },
                totalCurrentBalance: { type: Type.STRING, description: "The sum of all current balances for active accounts, formatted as a currency string." },
            },
            required: ['creditScore', 'totalActiveAccounts', 'totalSanctionedAmount', 'totalCurrentBalance']
        },
        allAccounts: {
            type: Type.ARRAY,
            description: "A comprehensive list of every single loan, credit card, or tradeline found in the report, both active and closed.",
            items: {
                type: Type.OBJECT,
                properties: {
                    creditorName: { type: Type.STRING },
                    accountNumber: { type: Type.STRING, description: "The masked account number (e.g., 'XXXX1234')." },
                    accountType: { type: Type.STRING, description: "e.g., 'Credit Card', 'Personal Loan', 'Auto Loan'" },
                    dateOpened: { type: Type.STRING, description: `Date Opened. ${dateFormatDescription}` },
                    dateClosed: { type: Type.STRING, description: `Date of closure, if applicable. Null otherwise. ${dateFormatDescription}` },
                    dateReported: { type: Type.STRING, description: `The last date the information for this account was reported or updated. ${dateFormatDescription}` },
                    lastPaymentDate: { type: Type.STRING, description: `The date of the last payment made. Null if no payments made. ${dateFormatDescription}` },
                    accountStatus: { type: Type.STRING, description: "e.g., 'Active', 'Closed'" },
                    sanctionedAmount: { type: Type.STRING, description: "The total loan amount or credit limit." },
                    currentBalance: { type: Type.STRING },
                    paymentHistory: { type: Type.STRING, description: "A 12-month payment history summary string, from most recent to oldest. Example: 'Mar-24: STD, Feb-24: 030, Jan-24: STD'. Use 'STD' or 'OK' for standard/on-time payments. Use numeric days past due (e.g., '030', '060') for late payments. Use 'XXX' for no data." },
                },
                required: ['creditorName', 'accountNumber', 'accountType', 'dateOpened', 'dateClosed', 'dateReported', 'lastPaymentDate', 'accountStatus', 'sanctionedAmount', 'currentBalance', 'paymentHistory']
            }
        },
        allInquiries: {
            type: Type.ARRAY,
            description: "A comprehensive list of every single credit inquiry found in the report.",
            items: {
                type: Type.OBJECT,
                properties: {
                    creditorName: { type: Type.STRING },
                    date: { type: Type.STRING, description: `Date of inquiry. ${dateFormatDescription}` },
                    purpose: { type: Type.STRING, description: "The purpose of the inquiry, if available (e.g., 'Personal Loan')." }
                },
                required: ['creditorName', 'date', 'purpose']
            }
        }
    }
};

async function callGeminiAPI(systemInstruction: string, prompt: string, schema: any) {
    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema: schema,
            },
        });
        return JSON.parse(response.text);
    } catch (error) {
        console.error("Error communicating with Gemini API:", error);
        if (error instanceof Error) {
            throw new Error(`API Error: ${error.message}`);
        }
        throw new Error("An unknown API error occurred.");
    }
}

export async function generateFullAnalysis(reportContent: string): Promise<any> {
    const systemInstruction = `You are a financial data extraction specialist. Your task is to perform a complete analysis of the provided CIBIL report.
    1.  Create a 'recentActivitySummary' of all significant activities within the last 30 days.
    2.  Calculate the 'overallSummary' by summing up the values for all 'Active' accounts and extracting the primary credit score.
    3.  Extract a comprehensive list of *all* accounts ('allAccounts') and *all* credit inquiries ('allInquiries'). Do not omit any.
    
    IMPORTANT RULES:
    - All dates must be formatted as DD-Mon-YYYY (e.g., 01-Aug-2025).
    - If no new inquiries/tradelines are found in the last 30 days, find and provide the single most recent one ever in the 'lastEverInquiry'/'lastEverTradeline' fields respectively.
    - In the 'otherObservations' field, alongside any negative points, ALWAYS include at least one positive reinforcement or encouraging observation based on the user's good financial behavior, such as a long credit history, consistent on-time payments on an account, or low utilization on a specific card. Frame it to be motivating.
    
    Present all extracted data in the single, requested JSON format.`;
    const prompt = `Please perform a full analysis and extract all required details from the following CIBIL report.\n\nREPORT:\n${reportContent}`;
    return callGeminiAPI(systemInstruction, prompt, fullAnalysisSchema);
}

async function generateAudioForText(text: string): Promise<string | null> {
    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [{ parts: [{ text }] }],
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                    voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: 'Kore' },
                    },
                },
            },
        });
        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        return base64Audio || null;
    } catch (error) {
        console.error("Error generating audio from Gemini API:", error);
        // Don't throw, just return null so the text part can still work
        return null;
    }
}

export async function generateResponse(reportContent: string, question: string): Promise<{ text: string; audio: string | null }> {
    try {
        const systemInstruction = `You are a highly intelligent financial assistant specializing in analyzing CIBIL reports. 
        Your task is to answer user questions based *exclusively* on the provided CIBIL report content. 
        You are a multilingual assistant. The user may ask questions in any language, such as Hindi or English. You MUST respond in the same language the user uses for their query.
        Do not use any external knowledge or make assumptions. 
        If the information required to answer the question is not present in the report, you must state that clearly.
        Be concise and accurate in your responses. Format your answers for readability.

        Here is the CIBIL report content:
        ---
        ${reportContent}
        ---`;

        const textResponse = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: [{ role: "user", parts: [{text: question}] }],
            config: {
                systemInstruction: systemInstruction,
            }
        });
        
        const responseText = textResponse.text;
        
        const audioContent = await generateAudioForText(responseText);

        return { text: responseText, audio: audioContent };

    } catch (error) {
        console.error("Error generating response from Gemini API:", error);
        if (error instanceof Error) {
            return { text: `Sorry, I encountered an error: ${error.message}`, audio: null };
        }
        return { text: "Sorry, I encountered an unknown error while trying to get a response.", audio: null };
    }
}