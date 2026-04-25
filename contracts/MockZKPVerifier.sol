// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../contracts/IZKPVerifier.sol";

/**
 * @title MockZKPVerifier
 * @notice Test mock that always returns true for proof verification.
 *         NEVER use in production — for testing only.
 */
contract MockZKPVerifier is IZKPVerifier {
    bool public shouldPass = true;

    function setPass(bool _pass) external {
        shouldPass = _pass;
    }

    function verifyProof(
        bytes calldata,
        uint256[] calldata
    ) external view override returns (bool) {
        return shouldPass;
    }
}
