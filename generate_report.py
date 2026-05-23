import docx
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

def set_cell_background(cell, color_hex):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), color_hex)
    tcPr.append(shd)

def create_document():
    doc = docx.Document()

    # Configurar la fuente predeterminada (Cuerpo) a Calibri 11pt
    style = doc.styles['Normal']
    font = style.font
    font.name = 'Calibri'
    font.size = Pt(11)

    # PORTADA
    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_run = title.add_run('Informe Técnico de Microservicios — Fase 2\n')
    title_run.bold = True
    title_run.font.size = Pt(24)
    
    doc.add_paragraph('\n')
    
    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle_run = subtitle.add_run('Proyecto: Almacén de Videojuegos Físico y Virtual\n')
    subtitle_run.font.size = Pt(16)
    
    doc.add_paragraph('\n\n\n')
    
    info = doc.add_paragraph()
    info.alignment = WD_ALIGN_PARAGRAPH.CENTER
    info.add_run('Integrantes: _________________________________\n\n')
    info.add_run('Enlace repositorio: ____________________________\n\n\n\n')
    info.add_run('UNAB 2025').bold = True
    
    doc.add_page_break()

    # SECCIÓN 1 — Arquitectura Final Implementada
    doc.add_heading('SECCIÓN 1 — Arquitectura Final Implementada', level=1)
    doc.add_paragraph('La arquitectura implementada consta de 4 contenedores Docker conectados a través de la red "videogame-net". El flujo de las peticiones es el siguiente: Clientes → API Gateway (Puerto 3000) → [Catalog-Service (3001), Inventory-Service (3002), Order-Service (3003)]. Cada uno de los microservicios de negocio cuenta con su propia base de datos SQLite independiente.')

    # SECCIÓN 2 — Descripción de microservicios
    doc.add_heading('SECCIÓN 2 — Descripción de microservicios', level=1)
    
    table_data = [
        ['Servicio', 'Puerto', 'Base de Datos', 'Endpoints Principales', 'Patrón Principal'],
        ['api-gateway', '3000', 'N/A', '/catalog/*, /inventory/*, /orders/*, /health', 'API Gateway'],
        ['catalog-service', '3001', 'SQLite', 'GET /catalog/products, POST /catalog/products', 'Database per Service'],
        ['inventory-service', '3002', 'SQLite', 'GET /inventory/:id, POST /inventory/reserve', 'Database per Service'],
        ['order-service', '3003', 'SQLite', 'POST /orders, POST /orders/:id/pay', 'Chained Microservice']
    ]
    
    table = doc.add_table(rows=1, cols=5)
    table.style = 'Table Grid'
    hdr_cells = table.rows[0].cells
    for i, col in enumerate(table_data[0]):
        hdr_cells[i].text = col
        set_cell_background(hdr_cells[i], 'FF6B00') # Encabezado sombreado en color naranja
        hdr_cells[i].paragraphs[0].runs[0].font.color.rgb = RGBColor(255, 255, 255)
        hdr_cells[i].paragraphs[0].runs[0].bold = True

    for row in table_data[1:]:
        row_cells = table.add_row().cells
        for i, item in enumerate(row):
            row_cells[i].text = str(item)
            
    doc.add_paragraph('\n')

    # SECCIÓN 3 — Patrones aplicados y justificación
    doc.add_heading('SECCIÓN 3 — Patrones aplicados y justificación', level=1)
    patterns = doc.add_paragraph()
    patterns.add_run('API Gateway: ').bold = True
    patterns.add_run('Punto de entrada único para todos los clientes, permitiendo aplicar autenticación centralizada.\n')
    patterns.add_run('Database per Service: ').bold = True
    patterns.add_run('Cada servicio tiene su propia base de datos SQLite independiente, asegurando el bajo acoplamiento.\n')
    patterns.add_run('Chained Microservice: ').bold = True
    patterns.add_run('El servicio de órdenes (order-service) consulta de manera sincrónica al catalog-service y al inventory-service al momento de crear una orden.\n')
    patterns.add_run('Circuit Breaker (Simulado): ').bold = True
    patterns.add_run('El endpoint /pay implementa una lógica de fallo controlado para simular un comportamiento de degradación y corte del circuito.\n')
    patterns.add_run('Health Check: ').bold = True
    patterns.add_run('Implementación del endpoint /health en cada servicio y un agregador en el gateway para monitorizar el estado global del sistema.')

    # SECCIÓN 4 — Instrucciones de ejecución Docker Compose
    doc.add_heading('SECCIÓN 4 — Instrucciones de ejecución Docker Compose', level=1)
    doc.add_paragraph('1. Clonar el repositorio del proyecto en la máquina local.', style='List Number')
    doc.add_paragraph('2. Crear el archivo .env basándose en el archivo .env.example proporcionado.', style='List Number')
    doc.add_paragraph('3. Ejecutar el comando "docker compose up --build" en la raíz del proyecto para construir y levantar los contenedores.', style='List Number')
    doc.add_paragraph('4. Verificar que los contenedores estén corriendo ejecutando "docker ps".', style='List Number')

    # SECCIÓN 5 — Evidencias de pruebas
    doc.add_heading('SECCIÓN 5 — Evidencias de pruebas', level=1)
    
    test_data = [
        ['Caso de uso', 'Método', 'URL', 'Body', 'Resultado esperado'],
        ['Consultar catálogo', 'GET', '/api/catalog/products', 'N/A', 'Array JSON con la lista de videojuegos'],
        ['Consultar inventario por sede', 'GET', '/api/inventory/sede/online', 'N/A', 'Array JSON con inventario de la sede'],
        ['Crear orden (validación de inventario entre servicios)', 'POST', '/api/orders', '{"user_id": "u1", "product_id": 1, "sede": "online", "quantity": 1}', 'Orden confirmada y stock reservado'],
        ['Simular pago exitoso', 'POST', '/api/orders/1/pay', '{"card_number": "1234"}', 'Payment successful y status confirmed'],
        ['Simular pago fallido', 'POST', '/api/orders/1/pay', '{"card_number": "1235"}', 'Payment failed y status failed']
    ]

    table2 = doc.add_table(rows=1, cols=5)
    table2.style = 'Table Grid'
    hdr_cells = table2.rows[0].cells
    for i, col in enumerate(test_data[0]):
        hdr_cells[i].text = col
        set_cell_background(hdr_cells[i], 'FF6B00')
        hdr_cells[i].paragraphs[0].runs[0].font.color.rgb = RGBColor(255, 255, 255)
        hdr_cells[i].paragraphs[0].runs[0].bold = True

    for row in test_data[1:]:
        row_cells = table2.add_row().cells
        for i, item in enumerate(row):
            row_cells[i].text = str(item)

    doc.add_paragraph('\n')

    # SECCIÓN 6 — Test del Mono
    doc.add_heading('SECCIÓN 6 — Test del Mono (manejo de fallos)', level=1)
    scenarios = doc.add_paragraph()
    scenarios.add_run('Escenario 1: ').bold = True
    scenarios.add_run('Servicio order-service caído. El API Gateway retorna un error HTTP 503 indicando "Service unavailable".\n')
    
    scenarios.add_run('Escenario 2: ').bold = True
    scenarios.add_run('Producto sin stock al intentar crear la orden. Order-service retorna status failed con mensaje explicativo.\n')
    
    scenarios.add_run('Escenario 3: ').bold = True
    scenarios.add_run('Pago con tarjeta que termina en número impar. Se simula un fallo controlado de la pasarela y la orden pasa a estado fallido.')

    # SECCIÓN 7 — Comparación Fase 1 vs Fase 2
    doc.add_heading('SECCIÓN 7 — Comparación Fase 1 vs Fase 2', level=1)
    
    comp_data = [
        ['Elemento', 'Fase 1 (Diseño)', 'Fase 2 (Implementado)', 'Ajuste'],
        ['Número de servicios', 'Varios propuestos', '4 servicios mínimos', 'Se redujo a lo esencial para el prototipo funcional'],
        ['Broker / Comunicación', 'Asíncrono (ej. Kafka)', 'Síncrono (HTTP/REST)', 'Para simplicidad en esta fase se usó comunicación REST'],
        ['Base de Datos', 'PostgreSQL / MongoDB', 'SQLite', 'Uso de bases de datos embebidas para agilizar el desarrollo'],
        ['Patrones', 'Event-Driven', 'Chained Microservice, API Gateway', 'Cambio hacia un modelo sincrónico más fácil de depurar'],
        ['Deployment', 'Kubernetes propuesto', 'Docker Compose', 'Orquestación simplificada con Docker Compose']
    ]

    table3 = doc.add_table(rows=1, cols=4)
    table3.style = 'Table Grid'
    hdr_cells = table3.rows[0].cells
    for i, col in enumerate(comp_data[0]):
        hdr_cells[i].text = col
        set_cell_background(hdr_cells[i], 'FF6B00')
        hdr_cells[i].paragraphs[0].runs[0].font.color.rgb = RGBColor(255, 255, 255)
        hdr_cells[i].paragraphs[0].runs[0].bold = True

    for row in comp_data[1:]:
        row_cells = table3.add_row().cells
        for i, item in enumerate(row):
            row_cells[i].text = str(item)

    doc.add_paragraph('\n')

    # SECCIÓN 8 — Conclusiones técnicas
    doc.add_heading('SECCIÓN 8 — Conclusiones técnicas', level=1)
    
    doc.add_paragraph('La arquitectura implementada demuestra una alta coherencia arquitectónica en relación con los patrones seleccionados para esta fase. La división de responsabilidades entre catálogo, inventario y órdenes permite un grado adecuado de independencia de los microservicios, y el API Gateway cumple eficientemente su función como punto único de entrada, centralizando aspectos transversales como el enrutamiento y la autenticación básica.')
    
    doc.add_paragraph('No obstante, la implementación mínima actual presenta ciertas limitaciones. El uso de llamadas HTTP sincrónicas mediante el patrón "Chained Microservice" genera un acoplamiento temporal entre los servicios; si catalog-service o inventory-service experimentan latencia o caídas, order-service se verá directamente afectado, lo que disminuye la disponibilidad global del sistema y puede conducir a una cascada de fallos en escenarios de alta concurrencia.')
    
    doc.add_paragraph('Para un ambiente de producción real, sería imperativo cambiar a una comunicación asíncrona basada en eventos (utilizando un message broker como Kafka o RabbitMQ) mediante el patrón Saga para el procesamiento de transacciones distribuidas. Además, las bases de datos SQLite deberían reemplazarse por soluciones robustas como PostgreSQL o MongoDB que soporten alta concurrencia, e incorporar un verdadero Circuit Breaker (como Resilience4j) en lugar de una simulación simple para proveer mayor tolerancia a fallos.')

    # Guardar documento
    doc.save('Informe_Tecnico_Fase2.docx')
    print('Informe generado exitosamente como Informe_Tecnico_Fase2.docx')

if __name__ == '__main__':
    create_document()
