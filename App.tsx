
import React, { useState, useMemo, useEffect } from 'react';
// Fix: Consolidating date-fns imports and removing unused parseISO to resolve "no exported member" errors.
import { 
  format, 
  addDays, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  getDay, 
  isSameMonth, 
  startOfWeek, 
  endOfWeek
} from 'date-fns';
import { zhCN } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { createClient } from '@supabase/supabase-js';
import { Shift, StaffSummary, STORE_RATES } from './types';
import { STORE_NAMES } from './constants';

/**
 * [配置已更新] 已填入您提供的 Supabase 凭证
 */
const SUPABASE_URL = 'https://ilivoejokohpvfawp.supabase.co'; 
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlsaXZvZWpvam5va29ocHZmYXdwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNjcwODQsImV4cCI6MjA4Mjk0MzA4NH0.tHKtSiKTaXRbDHspdpTBqxJW-YpPZ0Q0XEKBKpMISDk';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const PRESET_SLOTS = {
  zongbei: [
    { start: '10:30', end: '18:30', label: '早班 (8h)' },
    { start: '14:00', end: '22:00', label: '晚班 (8h)' },
    { start: '13:00', end: '18:00', label: '短班 (5h)' },
  ],
  haijiao: [
    { start: '13:00', end: '21:00', label: '全天班 (8h)' },
  ]
};

const App: React.FC = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [closedDays, setClosedDays] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'calendar' | 'salary'>('calendar');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Partial<Shift> | null>(null);
  const [loading, setLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // --- 从 Supabase 获取数据 ---
  const fetchData = async () => {
    setLoading(true);
    const start = format(startOfMonth(currentDate), 'yyyy-MM-dd');
    const end = format(endOfMonth(currentDate), 'yyyy-MM-dd');

    try {
      // 获取当月排班
      const { data: shiftsData, error: shiftsError } = await supabase
        .from('shifts')
        .select('*')
        .gte('date', start)
        .lte('date', end);

      if (shiftsError) throw shiftsError;

      // 获取店休日期
      const { data: closedData, error: closedError } = await supabase
        .from('closed_days')
        .select('date');

      if (closedError) throw closedError;

      if (shiftsData) setShifts(shiftsData);
      if (closedData) setClosedDays(closedData.map(d => d.date));
    } catch (err: any) {
      console.error("Supabase Error:", err.message);
      if (err.message.includes('permission denied')) {
        alert("数据库访问被拒绝！请检查 Supabase 控制台中 shifts 和 closed_days 表的 RLS Policy (策略) 是否已正确开启（设置为 Enable access to all users）。");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [currentDate]);

  // --- 增删改查逻辑 (Supabase) ---
  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShift?.staffName || !editingShift.date) return;
    setIsSyncing(true);

    const shiftData = {
      staffName: editingShift.staffName,
      storeId: editingShift.storeId,
      date: editingShift.date,
      startTime: editingShift.startTime,
      endTime: editingShift.endTime,
      isManualOverride: true
    };

    try {
      if (editingShift.id) {
        await supabase.from('shifts').update(shiftData).eq('id', editingShift.id);
      } else {
        await supabase.from('shifts').insert([shiftData]);
      }
      await fetchData();
    } catch (err) {
      alert("保存失败，请检查网络或数据库权限设置。");
    } finally {
      setIsSyncing(false);
      setIsModalOpen(false);
    }
  };

  const deleteShift = async (id: string) => {
    if (!window.confirm("确定彻底删除此云端记录？")) return;
    setIsSyncing(true);
    try {
      await supabase.from('shifts').delete().eq('id', id);
      await fetchData();
    } catch (err) {
      alert("删除失败");
    } finally {
      setIsSyncing(false);
      setIsModalOpen(false);
    }
  };

  const toggleDayStatus = async (dateStr: string) => {
    setIsSyncing(true);
    try {
      if (closedDays.includes(dateStr)) {
        await supabase.from('closed_days').delete().eq('date', dateStr);
      } else {
        await supabase.from('closed_days').insert([{ date: dateStr }]);
      }
      await fetchData();
    } catch (err) {
      alert("操作失败");
    } finally {
      setIsSyncing(false);
    }
  };

  // --- 逻辑计算 ---
  const calculateDuration = (start: string, end: string) => {
    const [h1, m1] = start.split(':').map(Number);
    const [h2, m2] = end.split(':').map(Number);
    let mins = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (mins < 0) mins += 24 * 60;
    return Math.max(0, mins / 60);
  };

  const salarySummary = useMemo(() => {
    const summary: Record<string, StaffSummary> = {};
    shifts.forEach(s => {
      const name = s.staffName.trim();
      if (!name || name === '/') return;
      if (!summary[name]) {
        summary[name] = { name, totalHours: 0, totalSalary: 0, details: { zongbeiHours: 0, haijiaoHours: 0 } };
      }
      const hours = calculateDuration(s.startTime, s.endTime);
      const rate = STORE_RATES[s.storeId];
      summary[name].totalHours += hours;
      summary[name].totalSalary += hours * rate;
      if (s.storeId === 'zongbei') summary[name].details.zongbeiHours += hours;
      else summary[name].details.haijiaoHours += hours;
    });
    return Object.values(summary).sort((a, b) => b.totalSalary - a.totalSalary);
  }, [shifts]);

  const exportToExcel = () => {
    const wb = XLSX.utils.book_new();
    const salaryData = salarySummary.map(s => ({
      '人员姓名': s.name, '总工时': s.totalHours.toFixed(1),
      '棕北工时(¥20)': s.details.zongbeiHours.toFixed(1), '海椒工时(¥18)': s.details.haijiaoHours.toFixed(1),
      '本月薪酬': s.totalSalary
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salaryData), "薪酬统计");
    XLSX.writeFile(wb, `白读书店_云同步报表_${format(currentDate, 'yyyy-MM')}.xlsx`);
  };

  // --- 渲染逻辑 ---
  const monthStart = startOfMonth(currentDate);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calendarEnd = endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 });
  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 font-sans text-slate-900">
      {/* 侧边栏 */}
      <nav className="w-full md:w-72 border-r border-slate-200 flex flex-col p-6 bg-white shadow-sm z-20">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-black italic shadow-lg shadow-indigo-100">B</div>
          <div className="flex flex-col">
            <h1 className="text-lg font-black tracking-tighter leading-tight">白读书店·云端</h1>
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Supabase Cloud Live</span>
          </div>
        </div>

        <div className="space-y-1.5 flex-1">
          <button onClick={() => setActiveTab('calendar')} className={`w-full text-left px-4 py-3 rounded-xl flex items-center gap-3 transition-all ${activeTab === 'calendar' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100 font-bold' : 'text-slate-500 hover:bg-slate-50'}`}>
            <i className="fas fa-calendar-alt w-5"></i> 智能排班
          </button>
          <button onClick={() => setActiveTab('salary')} className={`w-full text-left px-4 py-3 rounded-xl flex items-center gap-3 transition-all ${activeTab === 'salary' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100 font-bold' : 'text-slate-500 hover:bg-slate-50'}`}>
            <i className="fas fa-file-invoice-dollar w-5"></i> 薪酬报表
          </button>
        </div>

        <div className="mt-auto pt-6 border-t border-slate-100 space-y-4">
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
             <div className="flex justify-between items-center mb-1">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">数据库连接状态</span>
                <div className={`w-2 h-2 rounded-full ${isSyncing ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`}></div>
             </div>
             <p className="text-[9px] text-slate-500 font-medium truncate">
                ilivoejok...supabase.co
             </p>
          </div>
          <button onClick={exportToExcel} className="w-full py-3 bg-white border border-slate-200 rounded-xl text-xs font-black text-slate-600 hover:bg-slate-50 transition-all">
             <i className="fas fa-file-excel mr-2 text-emerald-500"></i> 下载结算报表
          </button>
        </div>
      </nav>

      {/* 主界面 */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        {loading && (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] z-50 flex items-center justify-center">
             <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">正在拉取云端数据...</span>
             </div>
          </div>
        )}

        <header className="h-20 border-b border-slate-200 flex items-center justify-between px-10 bg-white/80 backdrop-blur-md z-10">
          <div className="flex items-center gap-8">
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">{format(currentDate, 'yyyy年 MMMM', { locale: zhCN })}</h2>
            <div className="flex bg-slate-100 p-1 rounded-xl">
              <button onClick={() => setCurrentDate(addDays(currentDate, -30))} className="w-8 h-8 flex items-center justify-center hover:bg-white rounded-lg transition-all text-slate-400 hover:text-indigo-600"><i className="fas fa-chevron-left text-xs"></i></button>
              <button onClick={() => setCurrentDate(new Date())} className="px-4 h-8 flex items-center justify-center hover:bg-white rounded-lg transition-all text-xs font-black text-slate-600">本月</button>
              <button onClick={() => setCurrentDate(addDays(currentDate, 30))} className="w-8 h-8 flex items-center justify-center hover:bg-white rounded-lg transition-all text-slate-400 hover:text-indigo-600"><i className="fas fa-chevron-right text-xs"></i></button>
            </div>
          </div>
          <button onClick={() => { setEditingShift({ date: format(new Date(), 'yyyy-MM-dd'), startTime: '10:30', endTime: '18:30', storeId: 'zongbei' }); setIsModalOpen(true); }} className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-black hover:bg-indigo-500 transition-all shadow-lg shadow-indigo-100">
            <i className="fas fa-plus mr-2"></i> 新增排班
          </button>
        </header>

        <div className="flex-1 overflow-auto p-10">
          {activeTab === 'calendar' ? (
            <div className="grid grid-cols-7 border-t border-l border-slate-200 rounded-[2.5rem] overflow-hidden bg-white shadow-xl shadow-slate-200/50">
              {['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map(day => (
                <div key={day} className="py-5 text-center text-[10px] font-black text-slate-400 border-r border-b border-slate-200 bg-slate-50/50 uppercase tracking-widest">{day}</div>
              ))}
              {calendarDays.map((day, idx) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const isCurrentMonth = isSameMonth(day, monthStart);
                const isClosed = closedDays.includes(dateStr);
                const dayShifts = shifts.filter(s => s.date === dateStr);

                return (
                  <div key={idx} className={`min-h-[190px] p-3 border-r border-b border-slate-200 group relative transition-all hover:bg-slate-50/50 ${!isCurrentMonth ? 'bg-slate-50/30 opacity-40 grayscale' : ''}`}>
                    <div className="flex justify-between items-start mb-4">
                      <span className={`text-sm font-black ${isCurrentMonth ? 'text-slate-800' : 'text-slate-300'}`}>{format(day, 'd')}</span>
                      {isClosed && <span className="text-[9px] font-black text-rose-500 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">店休</span>}
                    </div>
                    
                    <div className="space-y-2">
                      {dayShifts.map(s => (
                        <div key={s.id} onClick={() => { setEditingShift(s); setIsModalOpen(true); }} className={`p-2 border rounded-xl cursor-pointer hover:shadow-sm transition-all ${s.storeId === 'zongbei' ? 'bg-indigo-50/50 border-indigo-100 text-indigo-700' : 'bg-emerald-50/50 border-emerald-100 text-emerald-700'}`}>
                          <div className="flex justify-between items-center mb-0.5"><span className="text-[10px] font-black truncate">{s.staffName}</span><span className="text-[8px] opacity-60 font-bold">{STORE_NAMES[s.storeId]}</span></div>
                          <div className="text-[9px] font-medium opacity-80">{s.startTime}-{s.endTime}</div>
                        </div>
                      ))}
                    </div>

                    <div className="absolute bottom-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => toggleDayStatus(dateStr)} className="w-7 h-7 bg-white rounded-lg shadow-sm border border-slate-200 text-rose-400 hover:bg-rose-50 flex items-center justify-center" title="设为店休"><i className="fas fa-moon text-[10px]"></i></button>
                      <button onClick={() => { setEditingShift({ date: dateStr, startTime: '10:30', endTime: '18:30', storeId: 'zongbei' }); setIsModalOpen(true); }} className="w-7 h-7 bg-indigo-600 rounded-lg shadow-sm text-white flex items-center justify-center hover:bg-indigo-700 transition-all" title="新增排班"><i className="fas fa-plus text-[10px]"></i></button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="max-w-5xl mx-auto space-y-10">
              <header className="flex justify-between items-end">
                <div>
                  <h3 className="text-4xl font-black tracking-tight text-slate-800">云端薪酬汇总</h3>
                  <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-2">Verified Realtime Data</p>
                </div>
                <div className="bg-white px-10 py-6 rounded-[2rem] border border-slate-100 shadow-sm text-right">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">本月品牌薪酬支出</p>
                   <p className="text-3xl font-black text-indigo-600">¥{salarySummary.reduce((acc, s) => acc + s.totalSalary, 0).toLocaleString()}</p>
                </div>
              </header>

              <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                      <th className="px-10 py-8">姓名</th><th className="px-10 py-8">累计工时</th><th className="px-10 py-8 text-right">应发薪酬</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {salarySummary.map((staff, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-10 py-8 font-black text-slate-800 text-lg">{staff.name}</td>
                        <td className="px-10 py-8"><span className="px-3 py-1.5 bg-slate-100 rounded-lg text-slate-600 font-bold text-sm">{staff.totalHours.toFixed(1)}h</span></td>
                        <td className="px-10 py-8 text-right font-black text-2xl text-slate-900">¥{staff.totalSalary.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* 编辑弹窗 */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2.5rem] w-full max-w-md shadow-2xl overflow-hidden border border-white">
            <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h4 className="font-black text-xl text-slate-800">{editingShift?.id ? '修改记录' : '新增云录入'}</h4>
              <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 rounded-xl hover:bg-white text-slate-300 flex items-center justify-center shadow-sm"><i className="fas fa-times"></i></button>
            </div>
            
            <form onSubmit={handleSaveShift} className="p-8 space-y-6">
              <div className="space-y-4">
                 <div className="flex gap-2">
                    {(['zongbei', 'haijiao'] as const).map(sid => (
                      <button key={sid} type="button" onClick={() => setEditingShift(prev => ({ ...prev, storeId: sid }))} className={`flex-1 py-3 rounded-xl border-2 font-black text-xs transition-all ${editingShift?.storeId === sid ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg' : 'bg-white border-slate-100 text-slate-400'}`}>
                        {STORE_NAMES[sid]}
                      </button>
                    ))}
                 </div>
                 <div className="grid grid-cols-2 gap-2">
                    {(PRESET_SLOTS[editingShift?.storeId || 'zongbei']).map((slot, i) => (
                      <button key={i} type="button" onClick={() => setEditingShift(prev => ({ ...prev, startTime: slot.start, endTime: slot.end }))} className="p-3 bg-slate-50 border border-slate-100 rounded-xl hover:border-indigo-400 text-left">
                         <p className="text-[9px] font-black text-slate-400 uppercase">{slot.label}</p>
                         <p className="text-xs font-bold text-slate-700">{slot.start}-{slot.end}</p>
                      </button>
                    ))}
                 </div>
                 <input type="text" required value={editingShift?.staffName || ''} onChange={e => setEditingShift(prev => ({ ...prev, staffName: e.target.value }))} className="w-full px-4 py-4 bg-slate-50 border border-slate-100 rounded-xl font-bold focus:ring-2 focus:ring-indigo-500/20" placeholder="姓名" />
              </div>

              <div className="pt-4 flex gap-4">
                {editingShift?.id && (
                  <button type="button" onClick={() => deleteShift(editingShift.id!)} className="px-6 py-3 text-rose-500 text-xs font-black uppercase hover:bg-rose-50 rounded-xl">彻底删除</button>
                )}
                <button type="submit" className="flex-1 py-4 bg-slate-900 text-white text-xs font-black rounded-xl shadow-xl uppercase tracking-widest">
                  {isSyncing ? '同步中...' : '提交至云端'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
