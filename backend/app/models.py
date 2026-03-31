"""
SQLAlchemy ORM models — ScanImage and Mask.
"""
import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from .database import Base


class ScanImage(Base):
    __tablename__ = "scan_images"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, nullable=False)
    storage_path = Column(String, nullable=False, unique=True)
    width = Column(Integer)
    height = Column(Integer)
    metadata_json = Column(JSON, default={})
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    masks = relationship("Mask", back_populates="scan_image", cascade="all, delete-orphan")


class Mask(Base):
    __tablename__ = "masks"

    id = Column(Integer, primary_key=True, index=True)
    scan_image_id = Column(Integer, ForeignKey("scan_images.id"), nullable=False)
    mask_path = Column(String, nullable=False, unique=True)
    source = Column(String, nullable=False)  # "ground_truth" | "sam3_auto" | "human_edit"
    dice_score = Column(Float, nullable=True)
    label = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    scan_image = relationship("ScanImage", back_populates="masks")
