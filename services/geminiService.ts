
import { GoogleGenAI, Type } from "@google/genai";
import { FinancialSummary } from "../types";

// Get business advice based on financial summary
export const getBusinessAdvice = async (summaryTotal: FinancialSummary, revenueHj: number, revenueZb: number) => {
  // Always create a new instance to use the latest API key right before making an API call
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `
    你是一位专业的书店经营顾问。请分析“白读”书店两家门店（合体核算）的财务数据：
    
    品牌总营收: ¥${summaryTotal.revenue}
    (其中 海椒市店营收: ¥${revenueHj}, 棕北店营收: ¥${revenueZb})
    品牌总支出: ¥${summaryTotal.expenses}
    品牌总利润: ¥${summaryTotal.profit}
    固定成本: ¥${summaryTotal.fixedCosts}, 变动成本: ¥${summaryTotal.variableCosts}
    
    注意：目前白读采取成本两店通用核算模式。
    请根据这些数据提供3-4条具体的中文经营建议。侧重于整体品牌成长、两店营收平衡、以及如何通过共享成本提高效率。
    请以精炼的要点形式输出，带上鼓励的语气。
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    // Use .text property directly as per guidelines (not a method)
    return response.text?.trim() || "暂时无法生成建议。";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "暂时无法生成建议。";
  }
};

// Analyze expense screenshot using Gemini vision capabilities
export const analyzeExpenseScreenshot = async (base64Image: string) => {
  // Always create a new instance to use the latest API key right before making an API call
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `
    你是一个专业的财务助手。请分析这张“白读”书店的电商订单截图，提取所有支出信息。
    支出类别必须是以下之一: "Book Procurement", "Drink Supplies", "Staff Wages", "Rent & Utilities", "Other"。
    
    输出要求：
    1. 识别金额、日期、项目名称。
    2. 不需要区分门店，这是公司整体成本。
    3. 根据项目名称归类。
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          { text: prompt },
          { inlineData: { mimeType: "image/jpeg", data: base64Image } }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              timestamp: { type: Type.STRING },
              itemDetail: { type: Type.STRING }
            },
            required: ["category", "amount", "itemDetail"]
          }
        }
      }
    });
    
    // Use .text property and trim before parsing as per guidelines
    const jsonStr = response.text?.trim() || "[]";
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error("Vision API Error:", error);
    throw error;
  }
};
