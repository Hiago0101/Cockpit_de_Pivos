from rest_framework.pagination import PageNumberPagination

class StandardResultsSetPagination(PageNumberPagination):
    """
    Paginação padrão do sistema: 25 registros por página,
    com suporte ao parâmetro de consulta ?page_size=...
    """
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 1000

class CatalogPagination(PageNumberPagination):
    """
    Paginação para cadastros e catálogos (Culturas, Safras, Fazendas, Pivôs/Talhões):
    Permite carregar todos os registros do catálogo para as listagens e seletores
    (até 10.000 itens) sem truncar silenciosamente em 25 registros.
    """
    page_size = 1000
    page_size_query_param = "page_size"
    max_page_size = 10000
