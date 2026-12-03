import io
import os
from collections import defaultdict
from datetime import datetime

from PIL import Image as PILImage, ImageOps
from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


def _format_date(value):
    if not value:
        return "-"
    if hasattr(value, "strftime"):
        return value.strftime("%d/%m/%Y")
    return str(value)


def _prepare_thumbnail(product, max_size=(70, 70)):
    """Load product image from disk, fix EXIF orientation, and return a PNG BytesIO buffer."""
    file_path = None
    if getattr(product, "image", None):
        try:
            file_path = product.image.path
        except Exception:
            file_path = None

    if (not file_path or not os.path.exists(file_path)) and getattr(product, "media", None):
        media_file = getattr(product.media, "file", None)
        if media_file:
            try:
                file_path = media_file.path
            except Exception:
                file_path = None

    if not file_path or not os.path.exists(file_path):
        return None

    try:
        with PILImage.open(file_path) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGB")
            img.thumbnail(max_size, PILImage.Resampling.LANCZOS)
            buf = io.BytesIO()
            img.save(buf, format="PNG")
            buf.seek(0)
            return buf, img.width, img.height
    except Exception:
        return None


def build_audit_excel_workbook(products, organization_name="Sindicato de Choferes Profesionales del Cantón Espejo"):
    """Build an .xlsx workbook containing all product fields and embedded thumbnails grouped by department."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Auditoría Inventario"
    ws.views.sheetView[0].showGridLines = True

    # Page setup for printing
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0

    # Styles
    thin_side = Side(style="thin", color="CBD5E1")
    border_all = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    title_font = Font(name="Calibri", size=15, bold=True, color="064E3B")
    subtitle_font = Font(name="Calibri", size=10, color="475569")
    dept_font = Font(name="Calibri", size=11, bold=True, color="047857")
    header_font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    body_font = Font(name="Calibri", size=9.5, color="0F172A")
    subtotal_font = Font(name="Calibri", size=10, bold=True, color="047857")
    summary_title_font = Font(name="Calibri", size=12, bold=True, color="0F172A")
    summary_header_font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    grand_total_font = Font(name="Calibri", size=10.5, bold=True, color="FFFFFF")

    dept_fill = PatternFill(start_color="ECFDF5", end_color="ECFDF5", fill_type="solid")
    header_fill = PatternFill(start_color="059669", end_color="059669", fill_type="solid")
    zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    subtotal_fill = PatternFill(start_color="D1FAE5", end_color="D1FAE5", fill_type="solid")
    summary_header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    grand_total_fill = PatternFill(start_color="059669", end_color="059669", fill_type="solid")

    align_center = Alignment(horizontal="center", vertical="center", wrap_text=True)
    align_left = Alignment(horizontal="left", vertical="center", wrap_text=True)
    align_right = Alignment(horizontal="right", vertical="center", wrap_text=True)

    headers = [
        "N°",
        "Foto",
        "Código de Activo",
        "Nombre / Descripción",
        "Marca",
        "Modelo",
        "Número de Serie",
        "Color",
        "Ubicación / Departamento",
        "Categoría",
        "Proveedor",
        "Estado Físico",
        "Fecha de Ingreso",
        "Fecha de Compra",
        "Último Mantenimiento",
        "Características Adicionales",
        "Cantidad",
        "Costo Unitario ($)",
        "Costo Total ($)",
    ]
    total_cols = len(headers)

    # Institutional Header
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=total_cols)
    ws.cell(row=1, column=1, value="REPORTE DE AUDITORÍA Y FISCALIZACIÓN - INVENTARIO TECNOLÓGICO").font = title_font
    ws.cell(row=1, column=1).alignment = align_center
    ws.row_dimensions[1].height = 26

    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=total_cols)
    ws.cell(
        row=2,
        column=1,
        value=f"{organization_name} — Fecha de emisión: {datetime.now().strftime('%d/%m/%Y %H:%M')}",
    ).font = subtitle_font
    ws.cell(row=2, column=1).alignment = align_center
    ws.row_dimensions[2].height = 18

    # Column widths
    col_widths = {
        1: 6,    # N°
        2: 13,   # Foto
        3: 18,   # Código
        4: 28,   # Nombre
        5: 16,   # Marca
        6: 16,   # Modelo
        7: 18,   # Serie
        8: 13,   # Color
        9: 22,   # Ubicación
        10: 20,  # Categoría
        11: 22,  # Proveedor
        12: 14,  # Estado
        13: 15,  # F. Ingreso
        14: 15,  # F. Compra
        15: 17,  # Últ. Mant
        16: 34,  # Características
        17: 11,  # Cantidad
        18: 16,  # Costo Unitario
        19: 16,  # Costo Total
    }
    for idx, width in col_widths.items():
        ws.column_dimensions[get_column_letter(idx)].width = width

    # Group products by department
    grouped = defaultdict(list)
    for p in products:
        dept_name = p.department.name if p.department else "Sin Ubicación"
        grouped[dept_name].append(p)

    sorted_depts = sorted(grouped.keys(), key=lambda x: x.lower())
    image_buffers = []  # Keep alive until wb.save() completes
    dept_summaries = []

    current_row = 4
    item_counter = 0

    for dept_name in sorted_depts:
        dept_products = sorted(grouped[dept_name], key=lambda p: (p.codigo or "").lower())

        # Department section banner
        ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=total_cols)
        banner_cell = ws.cell(
            row=current_row,
            column=1,
            value=f"UBICACIÓN / DEPARTAMENTO: {dept_name.upper()}",
        )
        banner_cell.font = dept_font
        banner_cell.fill = dept_fill
        banner_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        for col_idx in range(1, total_cols + 1):
            c = ws.cell(row=current_row, column=col_idx)
            c.fill = dept_fill
            c.border = border_all
        ws.row_dimensions[current_row].height = 24
        current_row += 1

        # Table headers
        for col_idx, header_text in enumerate(headers, start=1):
            cell = ws.cell(row=current_row, column=col_idx, value=header_text)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = align_center
            cell.border = border_all
        ws.row_dimensions[current_row].height = 26
        current_row += 1

        dept_total_qty = 0
        dept_total_cost = 0.0
        first_data_row = current_row

        for idx_in_dept, p in enumerate(dept_products):
            item_counter += 1
            unit_cost = float(p.costo or 0)
            qty = int(p.cantidad or 0)
            total_cost = unit_cost * qty
            dept_total_qty += qty
            dept_total_cost += total_cost

            thumb_result = _prepare_thumbnail(p)
            has_img = thumb_result is not None

            row_values = [
                item_counter,
                "" if has_img else "Sin foto",
                p.codigo or "-",
                p.nombre or "-",
                p.marca or "-",
                p.modelo or "-",
                p.serie or "-",
                p.color or "-",
                dept_name,
                p.category.name if p.category else "-",
                p.supplier.name if p.supplier else "-",
                p.estado or "-",
                _format_date(p.fecha_ingreso),
                _format_date(p.fecha_compra),
                _format_date(p.fecha_ultimo_mantenimiento),
                p.caracteristicas or "-",
                qty,
                round(unit_cost, 2),
                round(total_cost, 2),
            ]

            for col_idx, val in enumerate(row_values, start=1):
                cell = ws.cell(row=current_row, column=col_idx, value=val)
                cell.font = body_font
                cell.border = border_all
                if idx_in_dept % 2 == 1:
                    cell.fill = zebra_fill

                if col_idx in (1, 2, 12, 13, 14, 15):
                    cell.alignment = align_center
                elif col_idx in (17, 18, 19):
                    cell.alignment = align_right
                else:
                    cell.alignment = align_left

                if col_idx == 17:
                    cell.number_format = "#,##0"
                elif col_idx in (18, 19):
                    cell.number_format = "$#,##0.00"

            if has_img:
                buf, img_w, img_h = thumb_result
                image_buffers.append(buf)
                xl_img = XLImage(buf)
                xl_img.width = img_w
                xl_img.height = img_h
                ws.add_image(xl_img, f"B{current_row}")
                ws.row_dimensions[current_row].height = max(58, round(img_h * 0.85) + 8)
            else:
                ws.row_dimensions[current_row].height = 24

            current_row += 1

        last_data_row = current_row - 1
        dept_summaries.append((dept_name, dept_total_qty, dept_total_cost))

        # Department subtotal row
        ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=16)
        sub_label = ws.cell(
            row=current_row,
            column=1,
            value=f"SUBTOTAL DEPARTAMENTO ({dept_name.upper()})",
        )
        sub_label.alignment = Alignment(horizontal="right", vertical="center")
        for col_idx in range(1, total_cols + 1):
            c = ws.cell(row=current_row, column=col_idx)
            c.font = subtotal_font
            c.fill = subtotal_fill
            c.border = border_all

        qty_sub_cell = ws.cell(
            row=current_row,
            column=17,
            value=f"=SUM(Q{first_data_row}:Q{last_data_row})" if last_data_row >= first_data_row else 0,
        )
        qty_sub_cell.alignment = align_right
        qty_sub_cell.number_format = "#,##0"

        cost_sub_cell = ws.cell(
            row=current_row,
            column=19,
            value=f"=SUM(S{first_data_row}:S{last_data_row})" if last_data_row >= first_data_row else 0,
        )
        cost_sub_cell.alignment = align_right
        cost_sub_cell.number_format = "$#,##0.00"

        ws.row_dimensions[current_row].height = 22
        current_row += 2

    # Final Summary Section
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=6)
    sum_title = ws.cell(row=current_row, column=1, value="RESUMEN DE INVENTARIO Y TOTAL GENERAL")
    sum_title.font = summary_title_font
    ws.row_dimensions[current_row].height = 24
    current_row += 1

    # Summary Header
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=4)
    ws.cell(row=current_row, column=1, value="Departamento / Ubicación")
    ws.cell(row=current_row, column=5, value="Cantidad de Equipos")
    ws.cell(row=current_row, column=6, value="Valor Total Invertido ($)")
    for col_idx in range(1, 7):
        c = ws.cell(row=current_row, column=col_idx)
        c.font = summary_header_font
        c.fill = summary_header_fill
        c.border = border_all
        c.alignment = align_center if col_idx >= 5 else align_left
    ws.row_dimensions[current_row].height = 22
    current_row += 1

    summary_start_row = current_row
    for dept_name, dept_qty, dept_cost in dept_summaries:
        ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=4)
        ws.cell(row=current_row, column=1, value=dept_name)
        q_cell = ws.cell(row=current_row, column=5, value=dept_qty)
        q_cell.number_format = "#,##0"
        c_cell = ws.cell(row=current_row, column=6, value=round(dept_cost, 2))
        c_cell.number_format = "$#,##0.00"

        for col_idx in range(1, 7):
            cell = ws.cell(row=current_row, column=col_idx)
            cell.font = body_font
            cell.border = border_all
            cell.alignment = align_right if col_idx == 6 else (align_center if col_idx == 5 else align_left)
        ws.row_dimensions[current_row].height = 20
        current_row += 1

    summary_end_row = current_row - 1

    # Grand Total Row
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=4)
    ws.cell(row=current_row, column=1, value="TOTAL GENERAL (TODOS LOS DEPARTAMENTOS)")
    gt_qty = ws.cell(
        row=current_row,
        column=5,
        value=f"=SUM(E{summary_start_row}:E{summary_end_row})" if summary_end_row >= summary_start_row else 0,
    )
    gt_qty.number_format = "#,##0"
    gt_cost = ws.cell(
        row=current_row,
        column=6,
        value=f"=SUM(F{summary_start_row}:F{summary_end_row})" if summary_end_row >= summary_start_row else 0,
    )
    gt_cost.number_format = "$#,##0.00"

    for col_idx in range(1, 7):
        cell = ws.cell(row=current_row, column=col_idx)
        cell.font = grand_total_font
        cell.fill = grand_total_fill
        cell.border = border_all
        cell.alignment = align_right if col_idx == 6 else (align_center if col_idx == 5 else align_left)
    ws.row_dimensions[current_row].height = 24

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)

    for b in image_buffers:
        b.close()

    return output
