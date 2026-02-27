"""Mogi backend configuration."""

from pydantic import BaseModel


class ServerConfig(BaseModel):
    """HTTP/WebSocket server configuration."""

    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: list[str] = ["http://localhost:3000"]


class SimulationConfig(BaseModel):
    """Simulation parameters."""

    tick_interval_seconds: float = 2.0
    game_minutes_per_tick: int = 5
    max_agents: int = 10
    vision_radius: int = 8
    att_bandwidth: int = 5


class Config(BaseModel):
    """Top-level application configuration."""

    server: ServerConfig = ServerConfig()
    simulation: SimulationConfig = SimulationConfig()


config = Config()
