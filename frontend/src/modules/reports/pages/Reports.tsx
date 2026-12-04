import React, { useState, useEffect, useRef } from 'react';
import { FileBarChart, CheckSquare, Square, Download, Package, AlertTriangle, TrendingUp, Hash, FileText, ShieldCheck, FileSpreadsheet } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import jsPDF from 'jspdf';
import { applyAutoTable } from '@/shared/utils/pdfHelper';
import html2canvas from 'html2canvas';
import toast from 'react-hot-toast';
import api from '@/shared/services/api';
import { useInventoryWebSocket } from '@/modules/inventory/hooks/useInventoryWebSocket';
import type { Product, Department, Category } from '@/shared/types';
import { exportToExcel } from '@/shared/utils/exportHelpers';
import { generateTablePDF, generateAuditTablePDF } from '@/modules/inventory/utils/productPdfGenerator';

const Reports = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  // Selecciones
  const [includeAllProducts, setIncludeAllProducts] = useState(true);
  const [includeDepEquipos, setIncludeDepEquipos] = useState(true);
  const [includeDepCostos, setIncludeDepCostos] = useState(true);
  const [includeCatEquipos, setIncludeCatEquipos] = useState(true);
  const [includeCatCostos, setIncludeCatCostos] = useState(true);
  const [includeStatus, setIncludeStatus] = useState(true);
  const [includeAlerts, setIncludeAlerts] = useState(true);

  // Refs para capturar gráficos
  const depEquiposChartRef = useRef<HTMLDivElement>(null);
  const depCostosChartRef = useRef<HTMLDivElement>(null);
  const catEquiposChartRef = useRef<HTMLDivElement>(null);
  const catCostosChartRef = useRef<HTMLDivElement>(null);
  const statusChartRef = useRef<HTMLDivElement>(null);

  const fetchData = async () => {
    try {
      const [prodRes, depRes, catRes] = await Promise.all([
        api.get('/products/'),
        api.get('/departments/'),
        api.get('/categories/')
      ]);
      setProducts(prodRes.data);
      setDepartments(depRes.data);
      setCategories(catRes.data);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useInventoryWebSocket(fetchData);

  // Data computations
  const departmentSummary = departments.map((dep) => {
    const depProducts = products.filter(p => p.department === dep.id);
    const totalEquipos = depProducts.reduce((acc, curr) => acc + curr.cantidad, 0);
    const totalCosto = depProducts.reduce((acc, curr) => acc + (Number(curr.costo) * curr.cantidad), 0);
    return {
      ubicacion: dep.name,
      costo: totalCosto,
      equipos: totalEquipos
    };
  }).sort((a, b) => a.ubicacion.localeCompare(b.ubicacion));

  const categorySummary = categories.map((cat) => {
    const catProducts = products.filter(p => p.category === cat.id);
    const totalEquipos = catProducts.reduce((acc, curr) => acc + curr.cantidad, 0);
    const totalCosto = catProducts.reduce((acc, curr) => acc + (Number(curr.costo) * curr.cantidad), 0);
    return {
      categoria: cat.name,
      costo: totalCosto,
      equipos: totalEquipos
    };
  }).filter(c => c.costo > 0 || c.equipos > 0).sort((a, b) => b.costo - a.costo);

  const badStateProducts = products.filter(p => p.estado?.toLowerCase() === 'malo');
  const regularStateProducts = products.filter(p => p.estado?.toLowerCase() === 'regular');
  const alertProducts = [...regularStateProducts, ...badStateProducts];

  const estadoData = [
    { name: 'Bueno', value: products.filter(p => p.estado?.toLowerCase() === 'bueno' || p.estado?.toLowerCase() === 'bueno (resuelto)').length },
    { name: 'Regular', value: regularStateProducts.length },
    { name: 'Malo', value: badStateProducts.length },
    { name: 'De Baja', value: products.filter(p => p.estado?.toLowerCase() === 'de baja').length },
  ].filter(d => d.value > 0);

  const handleExportPDF = async () => {
    if (!includeDepEquipos && !includeDepCostos && !includeCatEquipos && !includeCatCostos && !includeStatus && !includeAlerts && !includeAllProducts) {
      toast.error('Selecciona al menos un reporte');
      return;
    }
    
    if (isExporting) return;
    setIsExporting(true);
    const toastId = toast.loading('Generando PDF consolidado...');

    try {
      const doc = new jsPDF('portrait');
      let currentY = 15;

      const addPageHeader = (title: string, subtitle: string) => {
        doc.setFontSize(16);
        doc.setTextColor(16, 185, 129); // Emerald 600
        doc.text(title, 14, currentY);
        currentY += 8;
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        doc.text(subtitle, 14, currentY);
        currentY += 15;
      };

      const captureAndAddChart = async (ref: React.RefObject<HTMLDivElement | null>, title: string) => {
        if (ref.current) {
          const canvas = await html2canvas(ref.current, { scale: 2, logging: false, useCORS: true });
          const imgData = canvas.toDataURL('image/png');
          const pdfWidth = doc.internal.pageSize.getWidth() - 28;
          const imgProps = doc.getImageProperties(imgData);
          const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
          
          if (currentY + pdfHeight > doc.internal.pageSize.getHeight() - 20) {
            doc.addPage();
            currentY = 20;
          }

          doc.setFontSize(12);
          doc.setTextColor(0, 0, 0);
          doc.text(title, 14, currentY);
          currentY += 5;
          doc.addImage(imgData, 'PNG', 14, currentY, pdfWidth, pdfHeight);
          currentY += pdfHeight + 10;
        }
      };

      doc.setFontSize(22);
      doc.setTextColor(0, 0, 0);
      doc.text('Reportes Consolidados de Inventario', 14, 20);
      doc.setFontSize(12);
      doc.text(`Generado el: ${new Date().toLocaleDateString('es-EC')}`, 14, 28);
      currentY = 45;

      // 1. Equipos por Ubicación
      if (includeDepEquipos) {
        if (currentY > 200) { doc.addPage(); currentY = 20; }
        addPageHeader('Cantidad de Equipos por Ubicación', 'Desglose de unidades físicas por departamento.');
        await captureAndAddChart(depEquiposChartRef, 'Gráfica de Equipos por Ubicación');
        
        const tableData = departmentSummary.map(d => [
          d.ubicacion,
          d.equipos.toString()
        ]);
        tableData.push(['TOTAL GENERAL', departmentSummary.reduce((acc, curr) => acc + curr.equipos, 0).toString()]);
        
        applyAutoTable(doc, {
          startY: currentY,
          head: [['Ubicación', 'Cantidad Equipos']],
          body: tableData,
          theme: 'grid',
          headStyles: { fillColor: [5, 150, 105] },
          styles: { fontSize: 9 },
          columnStyles: { 1: { halign: 'center' } }
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }

      // 2. Costos por Ubicación
      if (includeDepCostos) {
        if (currentY > doc.internal.pageSize.getHeight() - 60) { doc.addPage(); currentY = 20; }
        addPageHeader('Costos por Ubicación', 'Desglose de inversión monetaria por departamento.');
        await captureAndAddChart(depCostosChartRef, 'Gráfica de Costos por Ubicación');
        
        const tableData = departmentSummary.map(d => [
          d.ubicacion,
          `$${d.costo.toLocaleString('es-EC', { minimumFractionDigits: 2 })}`
        ]);
        tableData.push(['TOTAL GENERAL', `$${departmentSummary.reduce((acc, curr) => acc + curr.costo, 0).toLocaleString('es-EC', { minimumFractionDigits: 2 })}`]);
        
        applyAutoTable(doc, {
          startY: currentY,
          head: [['Ubicación', 'Costo Total']],
          body: tableData,
          theme: 'grid',
          headStyles: { fillColor: [5, 150, 105] },
          styles: { fontSize: 9 },
          columnStyles: { 1: { halign: 'right' } }
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }

      // 3. Equipos por Categoría
      if (includeCatEquipos) {
        if (currentY > doc.internal.pageSize.getHeight() - 60) { doc.addPage(); currentY = 20; }
        addPageHeader('Cantidad de Equipos por Categoría', 'Desglose de unidades físicas por categoría.');
        await captureAndAddChart(catEquiposChartRef, 'Gráfica de Equipos por Categoría');
        
        const tableData = categorySummary.map(c => [
          c.categoria,
          c.equipos.toString()
        ]);
        tableData.push(['TOTAL GENERAL', categorySummary.reduce((acc, curr) => acc + curr.equipos, 0).toString()]);

        applyAutoTable(doc, {
          startY: currentY,
          head: [['Categoría', 'Cantidad Equipos']],
          body: tableData,
          theme: 'grid',
          headStyles: { fillColor: [59, 130, 246] }, // blue-500
          styles: { fontSize: 9 },
          columnStyles: { 1: { halign: 'center' } }
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }

      // 4. Costos por Categoría
      if (includeCatCostos) {
        if (currentY > doc.internal.pageSize.getHeight() - 60) { doc.addPage(); currentY = 20; }
        addPageHeader('Costos por Categoría', 'Desglose de inversión monetaria por categoría.');
        await captureAndAddChart(catCostosChartRef, 'Gráfica de Costos por Categoría');
        
        const tableData = categorySummary.map(c => [
          c.categoria,
          `$${c.costo.toLocaleString('es-EC', { minimumFractionDigits: 2 })}`
        ]);
        tableData.push(['TOTAL GENERAL', `$${categorySummary.reduce((acc, curr) => acc + curr.costo, 0).toLocaleString('es-EC', { minimumFractionDigits: 2 })}`]);

        applyAutoTable(doc, {
          startY: currentY,
          head: [['Categoría', 'Costo Total']],
          body: tableData,
          theme: 'grid',
          headStyles: { fillColor: [59, 130, 246] }, // blue-500
          styles: { fontSize: 9 },
          columnStyles: { 1: { halign: 'right' } }
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }

      // 5. Estado
      if (includeStatus) {
        if (currentY > doc.internal.pageSize.getHeight() - 60) { doc.addPage(); currentY = 20; }
        addPageHeader('Estado Físico de los Equipos', 'Resumen general de las condiciones actuales.');
        await captureAndAddChart(statusChartRef, 'Gráfica de Estados');
        
        const tableData = estadoData.map(e => [
          e.name,
          e.value,
          `${((e.value / products.length) * 100).toFixed(1)}%`
        ]);
        
        applyAutoTable(doc, {
          startY: currentY,
          head: [['Estado', 'Cantidad', 'Porcentaje']],
          body: tableData,
          theme: 'grid',
          headStyles: { fillColor: [107, 114, 128] }, // gray-500
          styles: { fontSize: 9 },
          columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } }
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }

      // 6. Alertas con Fecha de Compra
      if (includeAlerts) {
        if (currentY > doc.internal.pageSize.getHeight() - 60) { doc.addPage(); currentY = 20; }
        addPageHeader('Alertas y Equipos que Requieren Atención', 'Listado de equipos en estado Regular y Malo con su fecha de compra.');
        
        const tableData = alertProducts.map(p => [
          p.codigo,
          p.nombre,
          p.department_name || '',
          p.estado || '',
          p.fecha_compra ? new Date(`${p.fecha_compra}T12:00:00`).toLocaleDateString('es-EC') : '-',
          p.fecha_ultimo_mantenimiento || 'N/A'
        ]);

        applyAutoTable(doc, {
          startY: currentY,
          head: [['Código', 'Equipo', 'Ubicación', 'Estado', 'Fecha Compra', 'Última Revisión']],
          body: tableData,
          theme: 'grid',
          headStyles: { fillColor: [245, 158, 11] }, // amber-500
          styles: { fontSize: 8.5 },
          columnStyles: { 4: { halign: 'center' }, 5: { halign: 'center' } }
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }

      // 7. Listado General de Equipos (con Fecha de Compra)
      if (includeAllProducts) {
        if (currentY > doc.internal.pageSize.getHeight() - 60) { doc.addPage(); currentY = 20; }
        addPageHeader('Listado Detallado de Equipos Tecnológicos', 'Inventario completo con código, producto, ubicación, estado, fecha de compra y costos.');
        
        const tableData = products.map(p => [
          p.codigo,
          p.nombre,
          p.department_name || '-',
          p.category_name || '-',
          p.estado || '-',
          p.fecha_compra ? new Date(`${p.fecha_compra}T12:00:00`).toLocaleDateString('es-EC') : '-',
          p.cantidad.toString(),
          `$${Number(p.costo || 0).toLocaleString('es-EC', { minimumFractionDigits: 2 })}`
        ]);

        applyAutoTable(doc, {
          startY: currentY,
          head: [['Código', 'Producto', 'Ubicación', 'Categoría', 'Estado', 'Fecha Compra', 'Cant.', 'Precio Unit.']],
          body: tableData,
          theme: 'grid',
          headStyles: { fillColor: [5, 150, 105], textColor: 255 },
          styles: { fontSize: 8 },
          columnStyles: {
            5: { halign: 'center' },
            6: { halign: 'center' },
            7: { halign: 'right' }
          }
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }

      doc.save(`Reporte_Consolidado_${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('Reporte generado exitosamente', { id: toastId });
    } catch (error: any) {
      console.error('Error generating report:', error);
      toast.error(`Error al generar el reporte: ${error?.message || 'Desconocido'}`, { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportInventoryExcel = () => {
    const excelData = products.map(p => ({
      'Código': p.codigo,
      'Nombre del Equipo': p.nombre,
      'Marca': p.marca || 'N/A',
      'Modelo': p.modelo || 'N/A',
      'Serie': p.serie || 'N/A',
      'Categoría': p.category_name || 'N/A',
      'Ubicación / Depto': p.department_name || 'N/A',
      'Cantidad': p.cantidad,
      'Costo Unitario ($)': p.costo,
      'Costo Total ($)': (Number(p.costo) * p.cantidad).toFixed(2),
      'Estado Físico': p.estado || 'N/A',
      'Fecha de Compra': p.fecha_compra ? new Date(`${p.fecha_compra}T12:00:00`).toLocaleDateString('es-EC') : (p.fecha_compra || 'N/A'),
      'Último Mantenimiento': p.fecha_ultimo_mantenimiento || 'N/A'
    }));
    exportToExcel(excelData, 'Reporte_Inventario_General', 'Inventario');
    toast.success('Reporte de inventario exportado a Excel');
  };

  const handleExportInventoryTablePDF = async () => {
    await generateTablePDF(products, `Inventario_Tabla_Equipos_${new Date().toISOString().split('T')[0]}.pdf`, 'INVENTARIO DE EQUIPOS TECNOLÓGICOS');
  };

  const formatAuditDate = (value?: string | null) => {
    if (!value) return '-';
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
    const d = match ? new Date(`${match[1]}T12:00:00`) : new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('es-EC');
  };

  const handleExportAuditPDF = async () => {
    await generateAuditTablePDF(
      products,
      `Reporte_Auditoria_Fiscalizacion_${new Date().toISOString().split('T')[0]}.pdf`,
      'REPORTE DE AUDITORÍA Y FISCALIZACIÓN - INVENTARIO TECNOLÓGICO'
    );
  };

  const handleExportAuditExcel = () => {
    const sorted = [...products].sort((a, b) => {
      const deptA = a.department_name || '';
      const deptB = b.department_name || '';
      const cmp = deptA.localeCompare(deptB);
      return cmp !== 0 ? cmp : (a.codigo || '').localeCompare(b.codigo || '');
    });

    const excelData = sorted.map((p, idx) => {
      const unitCost = Number(p.costo || 0);
      const totalCost = unitCost * (p.cantidad || 0);
      return {
        'N°': idx + 1,
        'Código de Activo': p.codigo,
        'Nombre / Descripción': p.nombre,
        'Marca': p.marca || '-',
        'Modelo': p.modelo || '-',
        'Número de Serie': p.serie || '-',
        'Color': p.color || '-',
        'Ubicación / Departamento': p.department_name || '-',
        'Categoría': p.category_name || '-',
        'Proveedor': p.supplier_name || '-',
        'Estado Físico': p.estado || '-',
        'Fecha de Ingreso': formatAuditDate(p.fecha_ingreso),
        'Fecha de Compra': formatAuditDate(p.fecha_compra),
        'Último Mantenimiento': formatAuditDate(p.fecha_ultimo_mantenimiento),
        'Características Adicionales': p.caracteristicas || '-',
        'Cantidad': p.cantidad,
        'Costo Unitario ($)': Number(unitCost.toFixed(2)),
        'Costo Total ($)': Number(totalCost.toFixed(2)),
        'Tiene Fotografía': p.image || p.media_url ? 'Sí' : 'No',
      };
    });

    exportToExcel(excelData, 'Reporte_Auditoria_Fiscalizacion', 'Auditoría');
    toast.success('Reporte de auditoría exportado a Excel');
  };

  const handleExportEquiposMaintenancesExcel = async () => {
    try {
      const res = await api.get('/maintenances/');
      const records = res.data || [];
      const excelData = records.map((m: any) => ({
        'Código Producto': m.product_codigo || m.product,
        'Equipo': m.product_name || 'N/A',
        'Fecha': m.fecha ? new Date(`${m.fecha}T12:00:00`).toLocaleDateString('es-EC') : (m.fecha || 'N/A'),
        'Técnico / Responsable': m.realizado_por,
        'Estado Resultante': m.estado_resultante,
        'Costo ($)': m.costo,
        'Descripción': m.descripcion
      }));
      exportToExcel(excelData, 'Reporte_Mantenimientos_Tecnologicos', 'Mantenimientos');
      toast.success('Mantenimientos exportados a Excel');
    } catch (e) {
      toast.error('Error al exportar mantenimientos');
    }
  };

  const CheckOption = ({ checked, onChange, title, description, icon: Icon, color }: any) => (
    <div 
      className={`relative p-4 rounded-2xl border-2 cursor-pointer transition-all duration-200 ${checked ? `border-${color}-500 bg-${color}-50` : 'border-gray-100 hover:border-gray-200 bg-white'}`}
      onClick={() => onChange(!checked)}
    >
      <div className="flex items-start gap-3">
        <div className={`mt-1 flex-shrink-0 ${checked ? `text-${color}-600` : 'text-gray-400'}`}>
          {checked ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <Icon className={`w-4 h-4 ${checked ? `text-${color}-600` : 'text-gray-500'}`} />
            <h3 className={`font-bold text-sm ${checked ? `text-${color}-900` : 'text-gray-900'}`}>{title}</h3>
          </div>
          <p className={`text-xs ${checked ? `text-${color}-700` : 'text-gray-500'}`}>{description}</p>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-7xl mx-auto pb-32">
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight flex items-center gap-3">
            <div className="p-2 bg-emerald-100 rounded-xl">
              <FileBarChart className="w-6 h-6 text-emerald-600" />
            </div>
            Reportes Personalizados
          </h1>
          <p className="text-gray-500 mt-2 text-base font-medium">Selecciona los módulos que deseas incluir y genera tu documento PDF.</p>
        </div>
        <button 
          onClick={handleExportPDF}
          disabled={isExporting || (!includeDepEquipos && !includeDepCostos && !includeCatEquipos && !includeCatCostos && !includeStatus && !includeAlerts && !includeAllProducts)}
          className="flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all font-bold shadow-lg shadow-emerald-200 disabled:opacity-50 disabled:cursor-not-allowed text-base w-full md:w-auto"
        >
          <Download className="w-5 h-5" />
          {isExporting ? 'Generando...' : 'Descargar Reporte PDF'}
        </button>
      </div>

      {/* Exportación Rápida a Excel y PDF */}
      <div className="mb-6 p-6 bg-emerald-900 text-white rounded-3xl shadow-md">
        <h2 className="text-xl font-black mb-2 flex items-center gap-2">
          <Download className="w-5 h-5 text-emerald-400" /> Exportación Rápida de Inventario Tecnológico
        </h2>
        <p className="text-xs text-emerald-200 font-medium mb-4">
          Descarga los reportes oficiales con fecha de compra, costos y detalles para control administrativo.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            onClick={handleExportInventoryExcel}
            className="px-4 py-3 bg-white/10 hover:bg-white/20 rounded-2xl font-bold text-xs text-white border border-white/20 transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            📊 Excel General (con Fecha de Compra)
          </button>

          <button
            onClick={handleExportInventoryTablePDF}
            className="px-4 py-3 bg-white/10 hover:bg-white/20 rounded-2xl font-bold text-xs text-white border border-white/20 transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            📄 PDF Tabla Completa (con Foto y Fecha)
          </button>

          <button
            onClick={handleExportEquiposMaintenancesExcel}
            className="px-4 py-3 bg-white/10 hover:bg-white/20 rounded-2xl font-bold text-xs text-white border border-white/20 transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            🔧 Excel Mantenimientos
          </button>
        </div>
      </div>

      {/* Reporte de Auditoría o Fiscalización */}
      <div className="mb-8 p-6 bg-white border-2 border-emerald-200 rounded-3xl shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold uppercase tracking-wider mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Fiscalización Oficial
            </div>
            <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
              Reporte de Auditoría o Fiscalización
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1 max-w-2xl">
              Genera el documento completo para auditoría con fotografía y todos los campos del producto (código, marca, modelo, serie, color, ubicación, categoría, proveedor, estado, fechas de ingreso/compra/mantenimiento, características y costos).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <button
              onClick={handleExportAuditPDF}
              className="px-5 py-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-2xl font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              <FileText className="w-4 h-4" />
              PDF Auditoría (Todo)
            </button>
            <button
              onClick={handleExportAuditExcel}
              className="px-5 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              Excel Auditoría (Todo)
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <CheckOption 
          checked={includeAllProducts} onChange={setIncludeAllProducts} 
          title="Listado General de Equipos" 
          description="Tabla completa de productos con fecha de compra y costos." 
          icon={FileText} color="emerald" 
        />
        <CheckOption 
          checked={includeDepEquipos} onChange={setIncludeDepEquipos} 
          title="Equipos por Ubicación" 
          description="Cantidad de equipos en cada departamento." 
          icon={Hash} color="emerald" 
        />
        <CheckOption 
          checked={includeDepCostos} onChange={setIncludeDepCostos} 
          title="Costos por Ubicación" 
          description="Inversión total por departamento." 
          icon={TrendingUp} color="emerald" 
        />
        <CheckOption 
          checked={includeCatEquipos} onChange={setIncludeCatEquipos} 
          title="Equipos por Categoría" 
          description="Cantidad de equipos en cada categoría." 
          icon={Hash} color="blue" 
        />
        <CheckOption 
          checked={includeCatCostos} onChange={setIncludeCatCostos} 
          title="Costos por Categoría" 
          description="Inversión total por categoría." 
          icon={TrendingUp} color="blue" 
        />
        <CheckOption 
          checked={includeStatus} onChange={setIncludeStatus} 
          title="Estado Físico" 
          description="Equipos según su estado (Bueno, Malo, etc)." 
          icon={Package} color="gray" 
        />
        <CheckOption 
          checked={includeAlerts} onChange={setIncludeAlerts} 
          title="Alertas (Regular/Malo)" 
          description="Equipos con fecha de compra que requieren atención." 
          icon={AlertTriangle} color="amber" 
        />
      </div>

      <h2 className="text-xl font-bold text-gray-900 mb-4">Vista Previa de Gráficas</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {includeDepEquipos && (
          <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #f3f4f6' }} ref={depEquiposChartRef}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 'bold', color: '#1f2937', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Equipos por Ubicación
            </h3>
            <div style={{ height: '300px', width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentSummary.slice(0, 10)} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="ubicacion" tick={{ fontSize: 11 }} tickMargin={10} axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <RechartsTooltip 
                    formatter={(value: any) => [value, 'Equipos']}
                    labelStyle={{ fontWeight: 'bold', color: '#374151' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                  />
                  <Bar dataKey="equipos" fill="#10b981" radius={[6, 6, 0, 0]} barSize={40} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {includeDepCostos && (
          <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #f3f4f6' }} ref={depCostosChartRef}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 'bold', color: '#1f2937', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Costos por Ubicación
            </h3>
            <div style={{ height: '300px', width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentSummary.slice(0, 10)} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="ubicacion" tick={{ fontSize: 11 }} tickMargin={10} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(val) => `$${val}`} axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <RechartsTooltip 
                    formatter={(value: any) => [`$${Number(value).toLocaleString('es-EC', { minimumFractionDigits: 2 })}`, 'Costo']}
                    labelStyle={{ fontWeight: 'bold', color: '#374151' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                  />
                  <Bar dataKey="costo" fill="#059669" radius={[6, 6, 0, 0]} barSize={40} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {includeCatEquipos && (
          <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #f3f4f6' }} ref={catEquiposChartRef}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 'bold', color: '#1f2937', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Equipos por Categoría
            </h3>
            <div style={{ height: '300px', width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categorySummary.slice(0, 10)} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="categoria" tick={{ fontSize: 11 }} tickMargin={10} axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <RechartsTooltip 
                    formatter={(value: any) => [value, 'Equipos']}
                    labelStyle={{ fontWeight: 'bold', color: '#374151' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                  />
                  <Bar dataKey="equipos" fill="#3b82f6" radius={[6, 6, 0, 0]} barSize={40} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {includeCatCostos && (
          <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #f3f4f6' }} ref={catCostosChartRef}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 'bold', color: '#1f2937', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Costos por Categoría
            </h3>
            <div style={{ height: '300px', width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categorySummary.slice(0, 10)} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="categoria" tick={{ fontSize: 11 }} tickMargin={10} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(val) => `$${val}`} axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <RechartsTooltip 
                    formatter={(value: any) => [`$${Number(value).toLocaleString('es-EC', { minimumFractionDigits: 2 })}`, 'Costo']}
                    labelStyle={{ fontWeight: 'bold', color: '#374151' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                  />
                  <Bar dataKey="costo" fill="#2563eb" radius={[6, 6, 0, 0]} barSize={40} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {includeStatus && (
          <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #f3f4f6' }} ref={statusChartRef}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 'bold', color: '#1f2937', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Estado de Equipos
            </h3>
            <div style={{ height: '300px', width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={estadoData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                    isAnimationActive={false}
                    label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {estadoData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={
                        entry.name === 'Bueno' ? '#10b981' : 
                        entry.name === 'Regular' ? '#f59e0b' : 
                        entry.name === 'Malo' ? '#ef4444' : '#6b7280'
                      } />
                    ))}
                  </Pie>
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {includeAlerts && (
          <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #f3f4f6', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: '300px' }}>
            <div style={{ width: '80px', height: '80px', backgroundColor: '#fef3c7', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
              <AlertTriangle style={{ width: '40px', height: '40px', color: '#d97706' }} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#1f2937', marginBottom: '8px' }}>Reporte de Alertas</h3>
            <p style={{ color: '#6b7280', textAlign: 'center', maxWidth: '300px' }}>
              Se generará una tabla detallada con {alertProducts.length} equipos que requieren atención.
            </p>
          </div>
        )}

      </div>
    </div>
  );
};

export default Reports;
