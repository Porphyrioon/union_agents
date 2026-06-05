"""Iron Law System - UAS 铁律核心模块"""

def decompose(*a, **kw):
    from iron_law.decomposer import decompose as _decompose
    return _decompose(*a, **kw)

def record_decomposition_outcome(*a, **kw):
    from iron_law.decomposer import record_decomposition_outcome as _fn
    return _fn(*a, **kw)

__all__ = ["decompose", "record_decomposition_outcome"]
