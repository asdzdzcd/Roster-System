from __future__ import annotations

from datetime import date

from pydantic import BaseModel, Field, field_validator

from .core.types import CalType, LeaveType, Status


class PodIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    lead_employee_id: int | None = None


class EmployeeIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    pod_id: int
    is_pod_lead: bool = False
    preferred_off_weekdays: list[int] = []
    max_consecutive_work_days: int = Field(default=6, ge=1, le=14)

    @field_validator("preferred_off_weekdays")
    @classmethod
    def _wd(cls, v):
        if any(x < 0 or x > 6 for x in v):
            raise ValueError("weekdays must be 0 (Mon) to 6 (Sun)")
        return sorted(set(v))


class BrandIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class ProcessIn(BaseModel):
    brand_id: int
    name: str = Field(min_length=1, max_length=80)
    calendar_type: CalType


class AssignmentIn(BaseModel):
    employee_id: int
    brand_id: int
    process_id: int


class RequirementIn(BaseModel):
    process_id: int
    weekday: int | None = Field(default=None, ge=0, le=6)
    on_date: date | None = None
    min_required: int = Field(ge=0, le=50)


class HolidayIn(BaseModel):
    date: date
    name: str = Field(min_length=1, max_length=120)


class LeaveIn(BaseModel):
    employee_id: int
    date: date
    type: LeaveType = LeaveType.LEAVE


class GenerateIn(BaseModel):
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")


class CellEditIn(BaseModel):
    employee_id: int
    date: date
    status: Status
    brand_id: int | None = None
    confirm: bool = False


class ResolveIn(BaseModel):
    action: str                      # REASSIGN | SWAP | KEEP
    employee_id: int | None = None
    off_on: date | None = None
    roster_id: int
    preview: bool = False
