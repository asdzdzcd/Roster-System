"""All tunables in one place. Every value can be overridden by an environment variable."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class AppSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./roster.db"
    default_min_required: int = 1        # used when a process has no coverage rule at all
    rest_min_week_days: int = 7          # a Mon-Sun week must have this many days in the month to need a rest day
    workload_lookback_days: int = 7      # "recent workload" window when ranking backups
    default_max_consecutive: int = 6
    solver_time_limit_s: float = 20.0
    solver_seed: int = 42
    default_month: str = "2026-11"
    # Objective weights (integers). Coverage dwarfs everything: mandatory beats preferences.
    w_gap: int = 10_000
    w_work_reward: int = 20              # reward for being on duty on a normal day (= penalty for an unnecessary off day)
    w_pref: int = 15                     # on duty on a preferred weekly-off weekday
    w_lead_work: int = 30                # a backup working a brand when not strictly needed
    w_balance: int = 2                   # spread workload across backups


settings = AppSettings()
