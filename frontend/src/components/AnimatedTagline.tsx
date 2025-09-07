import React, { useState, useEffect } from "react";

const AnimatedTagline: React.FC = () => {
  const [displayText, setDisplayText] = useState("defines");
  const [isDeleting, setIsDeleting] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [phase, setPhase] = useState<
    | "show-defines"
    | "delete-defines"
    | "type-that-finds"
    | "delete-that-finds"
    | "pause"
  >("show-defines");

  const originalText = "that finds";
  const targetText = "defines";

  useEffect(() => {
    const timer = setTimeout(
      () => {
        if (phase === "show-defines") {
          // Show "defines" and pause
          setDisplayText("defines");
          setPhase("pause");
        } else if (phase === "delete-defines") {
          // Delete "defines" from both ends
          if (currentIndex < Math.ceil(targetText.length / 2)) {
            const start = currentIndex;
            const end = targetText.length - currentIndex;
            setDisplayText(targetText.slice(start, end));
            setCurrentIndex(currentIndex + 1);
          } else {
            // "defines" is completely gone (0 chars), start typing "that finds"
            setDisplayText("");
            setPhase("type-that-finds");
            setCurrentIndex(0);
          }
        } else if (phase === "type-that-finds") {
          // Type "that finds" character by character
          if (currentIndex < originalText.length) {
            setDisplayText(originalText.slice(0, currentIndex + 1));
            setCurrentIndex(currentIndex + 1);
          } else {
            // "that finds" is fully typed, pause
            setPhase("pause");
            setCurrentIndex(0);
          }
        } else if (phase === "delete-that-finds") {
          // Delete "that finds" from both ends
          if (currentIndex < Math.ceil(originalText.length / 2)) {
            const start = currentIndex;
            const end = originalText.length - currentIndex;
            setDisplayText(originalText.slice(start, end));
            setCurrentIndex(currentIndex + 1);
          } else {
            // "that finds" is completely gone (0 chars), restart cycle
            setDisplayText("");
            setPhase("show-defines");
            setCurrentIndex(0);
          }
        } else if (phase === "pause") {
          // Pause for 2 seconds, then determine next phase
          setTimeout(() => {
            if (displayText === "defines") {
              // We just showed "defines", now delete it
              setPhase("delete-defines");
              setCurrentIndex(0);
            } else if (displayText === "that finds") {
              // We just showed "that finds", now delete it
              setPhase("delete-that-finds");
              setCurrentIndex(0);
            }
          }, 2000);
        }
      },
      phase === "type-that-finds" ? 100 : 80
    ); // Faster for typing, slower for deleting

    return () => clearTimeout(timer);
  }, [currentIndex, phase, originalText, targetText, displayText]);

  return (
    <span className="block">
      Music{" "}
      <span className="text-white font-semibold">
        {displayText}
        <span className="animate-pulse">|</span>
      </span>{" "}
      you
    </span>
  );
};

export default AnimatedTagline;
