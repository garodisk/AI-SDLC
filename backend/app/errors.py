"""Errors the record modules raise. `main.py` turns them into HTTP responses."""


class NotFound(Exception):
    """404: the record doesn't exist."""


class Invalid(Exception):
    """422: the request breaks a rule, such as a contact from another organization."""


class Conflict(Exception):
    """409: the record can't be changed this way, such as editing a stage-change entry."""
