from django.apps import AppConfig


def _patch_mssql_nvarchar_max():
    """
    Evita o erro 4189 do SQL Server em bancos com collation _SC (ex: Latin1_General_100_CI_AI_SC)
    quando o pyodbc envia strings longas (KML, GeoJSON, imagens Base64) como ntext
    (SQL_WLONGVARCHAR) em vez de nvarchar(max).
    """
    try:
        import pyodbc
        from mssql import base as mssql_base
    except ImportError:
        return

    cursor_cls = mssql_base.CursorWrapper
    if getattr(cursor_cls, "_cockpit_nvarchar_max_patched", False):
        return

    def _patched_execute(self, sql, params=None):
        self.last_sql = sql
        if "GROUP BY" in sql:
            sql, params = self.format_group_by_params(sql, params)
        sql = self.format_sql(sql, params)
        params = self.format_params(params)
        self.last_params = params

        has_long_str = bool(params) and any(
            isinstance(p, str) and len(p) > 2000 for p in params
        )
        if has_long_str:
            self.cursor.setinputsizes([
                (pyodbc.SQL_WVARCHAR, 0, 0) if (isinstance(p, str) and len(p) > 2000) else None
                for p in params
            ])
            self._used_long_inputsizes = True
        elif getattr(self, "_used_long_inputsizes", False):
            self.cursor.setinputsizes([])
            self._used_long_inputsizes = False

        try:
            return self.cursor.execute(sql, params)
        except mssql_base.Database.Error as e:
            self.connection._on_error(e)
            raise

    cursor_cls.execute = _patched_execute
    cursor_cls._cockpit_nvarchar_max_patched = True


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"
    verbose_name = "Núcleo e Segurança"

    def ready(self):
        _patch_mssql_nvarchar_max()
