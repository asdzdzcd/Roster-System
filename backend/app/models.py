"""SQLAlchemy models. Conflicts are NOT stored: the validator recomputes them from these tables."""
from __future__ import annotations

from datetime import date

from sqlalchemy import JSON, CheckConstraint, Date, Enum, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .core.types import CalType, LeaveType, Source, Status
from .db import Base


def _enum(e):
    return Enum(e, native_enum=False, length=40)


class RosterStatus(str):
    DRAFT, VALIDATED, PUBLISHED = "DRAFT", "VALIDATED", "PUBLISHED"


class Pod(Base):
    __tablename__ = "pod"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    lead_employee_id: Mapped[int | None] = mapped_column(Integer, nullable=True)   # plain int: avoids a pod<->employee FK cycle


class Employee(Base):
    __tablename__ = "employee"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    pod_id: Mapped[int] = mapped_column(ForeignKey("pod.id"))
    is_pod_lead: Mapped[bool] = mapped_column(default=False)
    preferred_off_weekdays: Mapped[list] = mapped_column(JSON, default=list)       # 0=Mon .. 6=Sun
    max_consecutive_work_days: Mapped[int] = mapped_column(Integer, default=6)
    __table_args__ = (CheckConstraint("max_consecutive_work_days >= 1"),)


class Brand(Base):
    __tablename__ = "brand"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)


class Process(Base):
    __tablename__ = "process"
    id: Mapped[int] = mapped_column(primary_key=True)
    brand_id: Mapped[int] = mapped_column(ForeignKey("brand.id"))
    name: Mapped[str] = mapped_column(String(80))
    calendar_type: Mapped[CalType] = mapped_column(_enum(CalType))
    __table_args__ = (UniqueConstraint("brand_id", "name"),)


class CoverageRequirement(Base):
    __tablename__ = "coverage_requirement"
    id: Mapped[int] = mapped_column(primary_key=True)
    process_id: Mapped[int] = mapped_column(ForeignKey("process.id"))
    weekday: Mapped[int | None] = mapped_column(Integer, nullable=True)
    on_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    min_required: Mapped[int] = mapped_column(Integer)
    __table_args__ = (
        CheckConstraint("weekday IS NULL OR on_date IS NULL"),   # a rule is by weekday OR by date OR default
        CheckConstraint("min_required >= 0"),
        UniqueConstraint("process_id", "weekday", "on_date"),
    )


class Assignment(Base):
    """KEY TABLE: a row = this employee is eligible and allocated for this process of this brand."""
    __tablename__ = "assignment"
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employee.id"))
    brand_id: Mapped[int] = mapped_column(ForeignKey("brand.id"))
    process_id: Mapped[int] = mapped_column(ForeignKey("process.id"))
    __table_args__ = (UniqueConstraint("employee_id", "process_id"),)


class Holiday(Base):
    __tablename__ = "holiday"
    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[date] = mapped_column(Date, unique=True)
    name: Mapped[str] = mapped_column(String(120))


class Leave(Base):
    __tablename__ = "leave"
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employee.id"))
    date: Mapped[date] = mapped_column(Date)
    type: Mapped[LeaveType] = mapped_column(_enum(LeaveType))
    __table_args__ = (UniqueConstraint("employee_id", "date"),)


class Roster(Base):
    __tablename__ = "roster"
    id: Mapped[int] = mapped_column(primary_key=True)
    month: Mapped[str] = mapped_column(String(7), unique=True)
    status: Mapped[str] = mapped_column(String(20), default=RosterStatus.DRAFT)
    last_solve: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    cells: Mapped[list["DailyAssignment"]] = relationship(cascade="all, delete-orphan", back_populates="roster")


class DailyAssignment(Base):
    __tablename__ = "daily_assignment"
    id: Mapped[int] = mapped_column(primary_key=True)
    roster_id: Mapped[int] = mapped_column(ForeignKey("roster.id", ondelete="CASCADE"))
    employee_id: Mapped[int] = mapped_column(ForeignKey("employee.id"))
    date: Mapped[date] = mapped_column(Date)
    status: Mapped[Status] = mapped_column(_enum(Status))
    brand_id: Mapped[int | None] = mapped_column(ForeignKey("brand.id"), nullable=True)
    calendar_off: Mapped[bool] = mapped_column(default=False)
    source: Mapped[Source] = mapped_column(_enum(Source), default=Source.SOLVER)
    roster: Mapped[Roster] = relationship(back_populates="cells")
    __table_args__ = (UniqueConstraint("roster_id", "employee_id", "date"),)
